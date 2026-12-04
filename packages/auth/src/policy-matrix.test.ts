import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import matrix from "../test/policy-matrix.json";
import {
  API_GRANTS,
  AUTH_STUB,
  REAL_POSTGRES_URL,
  connect,
  openTestDb,
  type TestDb,
} from "../test/test-db";
import { ACTIONS, ROLES, VISIBILITIES, type Action, type Role } from "./access";

/**
 * Runs the shared policy matrix against the real rules, in PGlite (in-memory Postgres) or, when
 * TEST_DATABASE_URL is set, a real Postgres server (see ../test/test-db.ts):
 * public.can() for every action, and row-level security on fixtures, checked as the same
 * database roles Supabase uses (anon, authenticated). For every persona and game it also
 * proves that what RLS shows equals what can() and hub_games() allow.
 */

type PersonJson = {
  memberships: {
    role: Role;
    clubId?: string;
    leagueId?: string;
    liveSeat?: boolean;
    isSuperAdmin?: boolean;
  }[];
  aal?: "aal1" | "aal2";
  leagueIds?: string[];
  purchasedFixtureIds?: string[];
  purchasedDownloadFixtureIds?: string[];
  assignedFixtureIds?: string[];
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
  downloadLimitReachedForClubIds?: string[];
  extraClubLeagues?: [string, string][];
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
const userId = (i: number) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
const personaIds = Object.fromEntries(Object.keys(personas).map((name, i) => [name, userId(i)]));

let db: TestDb;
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

/** Become this persona exactly as a Supabase API request would: role plus JWT claims. */
async function actAs(persona: string | null, sub?: string) {
  await db.exec("reset role");
  const p = persona ? personas[persona] : null;
  const claims = p || sub ? { sub: sub ?? personaIds[persona!], aal: p?.aal ?? "aal1" } : {};
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims)]);
  await db.exec(`set role ${p || sub ? "authenticated" : "anon"}`);
}

/** Back to the database owner, for seeding. */
async function asOwner() {
  await db.exec("reset role");
}

const baseClubLeagues: [string, string][] = [];

async function seedPeople() {
  for (const [name, p] of Object.entries(personas)) {
    if (!p) continue;
    for (const m of p.memberships) {
      const clubId = m.clubId ? await idFor("clubs", m.clubId) : null;
      const leagueId = m.leagueId ? await idFor("leagues", m.leagueId) : null;
      await db.query(
        `insert into public.memberships
           (user_id, role, club_id, league_id, live_seat, is_super_admin)
         values ($1, $2, $3, $4, $5, $6)`,
        [personaIds[name], m.role, clubId, leagueId, m.liveSeat ?? false, m.isSuperAdmin ?? false],
      );
      for (const league of p.leagueIds ?? []) {
        if (m.clubId) baseClubLeagues.push([m.clubId, league]);
      }
    }
  }
}

/** Fresh game rows for one matrix game. Returns the fixture uuid standing in for "f1". */
async function seedGame(
  g: GameJson,
): Promise<{ f1: string; f2: string; ownerClub: string | null }> {
  await asOwner();
  await db.exec(
    `truncate public.fixture_clients, public.fixture_shares, public.entitlements,
              public.operator_assignments, public.fixtures, public.club_leagues`,
  );
  for (const [club, league] of [...baseClubLeagues, ...(g.extraClubLeagues ?? [])]) {
    await db.query(`insert into public.club_leagues values ($1, $2) on conflict do nothing`, [
      await idFor("clubs", club),
      await idFor("leagues", league),
    ]);
  }
  await db.query(`update public.clubs set within_download_limit = not (code = any($1))`, [
    g.downloadLimitReachedForClubIds ?? [],
  ]);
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
    // A paid download includes watching, so checkout writes both rows.
    const grants: [string[] | undefined, string][] = [
      [p?.purchasedFixtureIds, "watch"],
      [p?.purchasedDownloadFixtureIds, "watch"],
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
  return { f1, f2: fixtures.f2!, ownerClub };
}

async function hubGameIds(): Promise<Set<string>> {
  const { rows } = await db.query<{ fixture_id: string }>(
    `select fixture_id from public.hub_games()`,
  );
  return new Set(rows.map((r) => r.fixture_id));
}

async function visibleFixtureIds(): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(`select id from public.fixtures`);
  return rows.map((r) => r.id);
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
  db = await openTestDb();
  await db.exec(AUTH_STUB);
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }
  await db.exec(API_GRANTS);
  await seedPeople();
});

afterAll(async () => {
  await db.close();
});

describe("policy matrix (database rules)", () => {
  for (const g of games) {
    describe(g.name, () => {
      let f1 = "";
      let f2 = "";
      let ownerClub: string | null = null;
      beforeAll(async () => {
        ({ f1, f2, ownerClub } = await seedGame(g.game));
      });
      for (const persona of Object.keys(personas)) {
        const allowed = new Set(expand([...(g.everyone ?? []), ...(g.allow[persona] ?? [])]));
        it(`${persona}: ${[...allowed].join(", ") || "nothing"}`, async () => {
          await actAs(personas[persona] ? persona : null);
          const got: string[] = [];
          for (const action of actions) if (await can(action, f1, ownerClub)) got.push(action);
          expect(got).toEqual(actions.filter((a) => allowed.has(a)));

          // Row-level security shows exactly the games can() or the Hub list allow.
          const listed = personas[persona] ? await hubGameIds() : new Set<string>();
          const expected: string[] = [];
          for (const f of [f1, f2]) {
            if ((await can("watch", f, null)) || (await can("review", f, null)) || listed.has(f))
              expected.push(f);
          }
          expect((await visibleFixtureIds()).sort()).toEqual(expected.sort());
        });
      }
    });
  }
});

describe("database guards", () => {
  beforeAll(asOwner);

  it("turns on row-level security for every table", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("lets the API call only the three intended functions, each by the right roles", async () => {
    // Everything in public is reachable at /rest/v1/rpc/*; helpers live in app_hidden.
    const { rows } = await db.query<{ name: string; anon: boolean; authenticated: boolean }>(
      `select p.proname as name,
              has_function_privilege('anon', p.oid, 'execute') as anon,
              has_function_privilege('authenticated', p.oid, 'execute') as authenticated
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' order by 1`,
    );
    expect(rows).toEqual([
      { name: "can", anon: true, authenticated: true },
      { name: "can_manage_club", anon: false, authenticated: true },
      { name: "hub_games", anon: false, authenticated: true },
    ]);
  });

  it("enforces the seat cap for the server role, which can't call the check directly", async () => {
    // service_role is how our server writes (Supabase's secret key): it bypasses RLS and
    // holds no EXECUTE on app_hidden, yet the cap must still hold.
    const club = await idFor("clubs", "seattrigger");
    const add = (i: number) =>
      db.query(
        `insert into public.memberships (user_id, role, club_id, live_seat) values ($1, 'coach', $2, true)`,
        [userId(940 + i), club],
      );
    try {
      await db.exec("set role service_role");
      for (let i = 0; i < 5; i++) await add(i);
      await expect(add(5)).rejects.toThrow(/5 free Toppa Live seats/);
    } finally {
      await asOwner();
    }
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

  it("lets only the club's Super Admin, or Toppa staff with MFA, manage the club", async () => {
    await seedGame(games[0]!.game);
    const spx = await idFor("clubs", "spx");
    const kws = await idFor("clubs", "kws");
    const manages = async (persona: string, club: string) => {
      await actAs(persona);
      const { rows } = await db.query<{ ok: boolean }>(`select public.can_manage_club($1) as ok`, [
        club,
      ]);
      return rows[0]!.ok;
    };
    expect(await manages("home_super_admin_no_seat", spx)).toBe(true);
    expect(await manages("home_super_admin_no_seat", kws)).toBe(false);
    expect(await manages("home_admin", spx)).toBe(false);
    expect(await manages("home_coach", spx)).toBe(false);
    expect(await manages("toppa_staff", kws)).toBe(true);
    expect(await manages("toppa_staff_aal1", kws)).toBe(false);
    await asOwner();
  });

  it.runIf(REAL_POSTGRES_URL)(
    "never hands out a 6th seat, even when two requests race (real Postgres only)",
    async () => {
      const club = await idFor("clubs", "seatrace");
      for (let i = 0; i < 4; i++) {
        await db.query(
          `insert into public.memberships (user_id, role, club_id, live_seat) values ($1, 'coach', $2, true)`,
          [userId(920 + i), club],
        );
      }
      const [a, b] = [await connect(REAL_POSTGRES_URL!), await connect(REAL_POSTGRES_URL!)];
      const addSeat = (c: TestDb, i: number) =>
        c.query(
          `insert into public.memberships (user_id, role, club_id, live_seat) values ($1, 'coach', $2, true)`,
          [userId(930 + i), club],
        );
      try {
        await a.exec("begin");
        await b.exec("begin");
        await addSeat(a, 0); // takes the 5th seat and holds the club lock
        const raced = addSeat(b, 1).then(
          () => "granted",
          (e: Error) => e.message,
        ); // waits for the lock
        await a.exec("commit");
        expect(await raced).toMatch(/5 free Toppa Live seats/);
        await b.exec("rollback");
      } finally {
        await a.close();
        await b.close();
      }
      const { rows } = await db.query<{ n: string }>(
        `select count(*)::text as n from public.memberships where club_id = $1 and live_seat`,
        [club],
      );
      expect(rows[0]!.n).toBe("5");
    },
  );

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

  it("judges a coach of two clubs club by club (one locked, one not)", async () => {
    const g = games.find((x) => x.name === "club, both teams are clients, home analysis")!;
    const { f1 } = await seedGame({ ...g.game, quotaHiddenForClubIds: ["spx"] });
    const dual = userId(980);
    for (const club of ["spx", "kws"]) {
      await db.query(
        `insert into public.memberships (user_id, role, club_id) values ($1, 'coach', $2)`,
        [dual, await idFor("clubs", club)],
      );
    }
    const spx = await idFor("clubs", "spx");
    const kws = await idFor("clubs", "kws");
    await actAs(null, dual);
    expect(await can("read_analysis", f1, spx)).toBe(false);
    expect(await can("write_analysis", f1, spx)).toBe(false);
    expect(await can("read_analysis", f1, kws)).toBe(true);
    expect(await can("write_analysis", f1, kws)).toBe(true);
    const { rows } = await db.query(`select * from public.hub_games()`);
    expect(rows).toEqual([{ fixture_id: f1, locked: false }]);
    await asOwner();
    await db.query(`delete from public.memberships where user_id = $1`, [dual]);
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
