import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import matrix from "../test/policy-matrix.json";
import { ACTIONS, ROLES, VISIBILITIES, type Action, type Role } from "./access";

/**
 * Runs the shared policy matrix against the real rules: the Postgres function public.can()
 * from supabase/migrations, in an in-memory Postgres (PGlite). There is no second copy.
 */

type PersonJson = {
  memberships: { role: Role; clubId?: string; leagueId?: string; liveSeat?: boolean }[];
  leagueIds?: string[];
  purchasedFixtureIds?: string[];
  purchasedDownloadFixtureIds?: string[];
  assignedFixtureIds?: string[];
  withinDownloadLimit?: boolean;
} | null;

type GameJson = {
  fixtureId: string;
  visibility: string;
  clientClubIds: string[];
  sharedWithClubIds?: string[];
  sharedWithLeagueIds?: string[];
  analysisOwnerClubId?: string;
  isWithdrawn?: boolean;
  quotaHiddenForClubIds?: string[];
  liveWindowOpen?: boolean;
  uploadWindowOpen?: boolean;
};

const actions = matrix.actions as Action[];
const personas = matrix.personas as unknown as Record<string, PersonJson>;
const sets = matrix.sets as Record<string, string[]>;
const expand = (list: string[]) =>
  list.flatMap((a) => (a.startsWith("@") ? (sets[a.slice(1)] ?? [a]) : [a]));
const games = matrix.games as unknown as {
  name: string;
  game: GameJson;
  everyone?: string[];
  allow: Record<string, string[]>;
}[];

const MIGRATIONS = fileURLToPath(new URL("../../../supabase/migrations", import.meta.url));
/** Stand-in for Supabase's auth.uid(), which reads the signed-in user from the request. */
const AUTH_STUB = `
  create schema auth;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;

const userId = (i: number) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
const personaIds = Object.fromEntries(Object.keys(personas).map((name, i) => [name, userId(i)]));

let db: PGlite;
const ids = new Map<string, string>(); // club/league code or fixture key → uuid

async function idFor(table: "clubs" | "leagues", code: string): Promise<string> {
  const key = `${table}:${code}`;
  const known = ids.get(key);
  if (known) return known;
  const { rows } = await db.query<{ id: string }>(
    `insert into public.${table} (code, name) values ($1, $1) returning id`,
    [code],
  );
  const id = rows[0]!.id;
  ids.set(key, id);
  return id;
}

async function actAs(persona: string | null) {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [
    persona ? personaIds[persona] : "",
  ]);
}

async function seedPeople() {
  for (const [name, p] of Object.entries(personas)) {
    if (!p) continue;
    for (const m of p.memberships) {
      const clubId = m.clubId ? await idFor("clubs", m.clubId) : null;
      const leagueId = m.leagueId ? await idFor("leagues", m.leagueId) : null;
      await db.query(
        `insert into public.memberships
           (user_id, role, club_id, league_id, live_seat, within_download_limit)
         values ($1, $2, $3, $4, $5, $6)`,
        [
          personaIds[name],
          m.role,
          clubId,
          leagueId,
          m.liveSeat ?? false,
          p.withinDownloadLimit ?? true,
        ],
      );
      for (const league of p.leagueIds ?? []) {
        if (!clubId) continue;
        await db.query(`insert into public.club_leagues values ($1, $2) on conflict do nothing`, [
          clubId,
          await idFor("leagues", league),
        ]);
      }
    }
  }
}

/** Fresh game rows for one matrix game. Returns the fixture uuid standing in for "f1". */
async function seedGame(g: GameJson): Promise<{ f1: string; ownerClub: string | null }> {
  await db.exec(
    `truncate public.fixture_clients, public.fixture_shares, public.entitlements,
              public.operator_assignments, public.fixtures`,
  );
  const insertFixture = async () => {
    const live = g.liveWindowOpen
      ? `now() - interval '1 hour', now() + interval '1 hour'`
      : `now() - interval '3 hours', now() - interval '1 hour'`;
    const uploads = g.uploadWindowOpen ? `now() + interval '1 hour'` : `now() - interval '1 hour'`;
    const { rows } = await db.query<{ id: string }>(
      `insert into public.fixtures (visibility, is_withdrawn, live_from, live_until, uploads_until)
       values ($1, $2, ${live}, ${uploads}) returning id`,
      [g.visibility, g.isWithdrawn ?? false],
    );
    return rows[0]!.id;
  };
  const fixtures: Record<string, string> = { f1: await insertFixture(), f2: await insertFixture() };
  const f1 = fixtures.f1!;

  for (const club of g.clientClubIds) {
    await db.query(`insert into public.fixture_clients values ($1, $2, $3)`, [
      f1,
      await idFor("clubs", club),
      g.quotaHiddenForClubIds?.includes(club) ?? false,
    ]);
  }
  for (const club of g.sharedWithClubIds ?? []) {
    await db.query(`insert into public.fixture_shares (fixture_id, club_id) values ($1, $2)`, [
      f1,
      await idFor("clubs", club),
    ]);
  }
  for (const league of g.sharedWithLeagueIds ?? []) {
    await db.query(`insert into public.fixture_shares (fixture_id, league_id) values ($1, $2)`, [
      f1,
      await idFor("leagues", league),
    ]);
  }
  for (const [name, p] of Object.entries(personas)) {
    const grants: [string[] | undefined, string][] = [
      [p?.purchasedFixtureIds, "watch"],
      [p?.purchasedDownloadFixtureIds, "download"],
    ];
    for (const [list, kind] of grants) {
      for (const key of list ?? []) {
        await db.query(
          `insert into public.entitlements (user_id, fixture_id, kind) values ($1, $2, $3)`,
          [personaIds[name], fixtures[key], kind],
        );
      }
    }
    for (const key of p?.assignedFixtureIds ?? []) {
      await db.query(`insert into public.operator_assignments values ($1, $2)`, [
        personaIds[name],
        fixtures[key],
      ]);
    }
  }
  const ownerClub = g.analysisOwnerClubId ? await idFor("clubs", g.analysisOwnerClubId) : null;
  return { f1, ownerClub };
}

async function can(action: Action, fixture: string, ownerClub: string | null) {
  const { rows } = await db.query<{ ok: boolean }>(`select public.can($1, $2, $3) as ok`, [
    action,
    fixture,
    ownerClub,
  ]);
  return rows[0]!.ok;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(AUTH_STUB);
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }
  await seedPeople();
});

afterAll(async () => {
  await db.close();
});

describe("policy matrix (database rules)", () => {
  for (const g of games) {
    describe(g.name, () => {
      let f1 = "";
      let ownerClub: string | null = null;
      beforeAll(async () => {
        ({ f1, ownerClub } = await seedGame(g.game));
      });
      for (const persona of Object.keys(personas)) {
        const allowed = new Set(expand([...(g.everyone ?? []), ...(g.allow[persona] ?? [])]));
        it(`${persona}: ${[...allowed].join(", ") || "nothing"}`, async () => {
          await actAs(personas[persona] ? persona : null);
          const got: string[] = [];
          for (const action of actions) if (await can(action, f1, ownerClub)) got.push(action);
          expect(got).toEqual(actions.filter((a) => allowed.has(a)));
        });
      }
    });
  }
});

describe("database guards", () => {
  it("turns on row-level security for every table", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("rejects an unknown action instead of quietly saying no", async () => {
    await expect(db.query(`select public.can('wach', gen_random_uuid())`)).rejects.toThrow(
      /unknown action/,
    );
  });

  it("allows at most 5 free Toppa Live seats per club", async () => {
    const club = await idFor("clubs", "seatcap");
    const add = (i: number) =>
      db.query(
        `insert into public.memberships (user_id, role, club_id, live_seat) values ($1, 'coach', $2, true)`,
        [userId(900 + i), club],
      );
    for (let i = 0; i < 5; i++) await add(i);
    await expect(add(5)).rejects.toThrow(/5 free Toppa Live seats/);
  });

  it("gives seats only to coaches and club admins", async () => {
    const club = await idFor("clubs", "seatrole");
    await expect(
      db.query(
        `insert into public.memberships (user_id, role, club_id, live_seat) values ($1, 'player', $2, true)`,
        [userId(950), club],
      ),
    ).rejects.toThrow();
  });

  it("allows exactly one Super Admin per club", async () => {
    const club = await idFor("clubs", "superadmin");
    const add = (i: number) =>
      db.query(
        `insert into public.memberships (user_id, role, club_id, is_super_admin) values ($1, 'club_admin', $2, true)`,
        [userId(960 + i), club],
      );
    await add(0);
    await expect(add(1)).rejects.toThrow(/one_super_admin/);
  });
});

describe("Analysis Hub list", () => {
  it("shows a game over the storage limit as locked, and won't play it", async () => {
    const g = games.find((x) => x.game.quotaHiddenForClubIds?.length)!;
    const { f1 } = await seedGame(g.game);
    await actAs("home_coach");
    const { rows } = await db.query<{ fixture_id: string; locked: boolean }>(
      `select * from public.hub_games()`,
    );
    expect(rows).toEqual([{ fixture_id: f1, locked: true }]);
    expect(await can("review", f1, null)).toBe(false);
  });

  it("lists shared games for the club they were shared with, unlocked", async () => {
    const g = games.find((x) => x.game.sharedWithClubIds?.length)!;
    const { f1 } = await seedGame(g.game);
    await actAs("away_coach");
    const { rows } = await db.query(`select * from public.hub_games()`);
    expect(rows).toEqual([{ fixture_id: f1, locked: false }]);
  });

  it("never lists a withdrawn game", async () => {
    const g = games.find((x) => x.game.isWithdrawn)!;
    await seedGame(g.game);
    await actAs("home_coach");
    const { rows } = await db.query(`select * from public.hub_games()`);
    expect(rows).toEqual([]);
  });
});

describe("policy matrix coverage", () => {
  it("covers every role, visibility and action, and names only known ones", () => {
    const roles = new Set(
      Object.values(personas).flatMap((p) => (p ? p.memberships.map((m) => m.role) : [])),
    );
    expect(ROLES.filter((r) => !roles.has(r))).toEqual([]);
    const vis = new Set(games.map((g) => g.game.visibility));
    expect(VISIBILITIES.filter((v) => !vis.has(v))).toEqual([]);
    expect([...actions]).toEqual([...ACTIONS]);
    const granted = new Set(
      games.flatMap((g) => expand([...(g.everyone ?? []), ...Object.values(g.allow).flat()])),
    );
    expect(actions.filter((a) => !granted.has(a))).toEqual([]);
    for (const g of games) {
      for (const [name, list] of Object.entries(g.allow)) {
        expect(personas).toHaveProperty(name);
        for (const a of expand(list)) expect(actions).toContain(a);
      }
    }
  });
});
