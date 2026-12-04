import { describe, expect, it } from "vitest";
import matrix from "../test/policy-matrix.json";
import { can, type Action, type Game, type Person, type Role, type Visibility } from "./can";

/**
 * Runs the shared policy matrix against can(). The same JSON will be run against the
 * Postgres RLS policies, so the TypeScript and SQL policies can't drift apart.
 */

type PersonJson = {
  memberships: { role: Role; clubId?: string; leagueId?: string; liveSeat?: boolean }[];
  leagueIds?: string[];
  purchasedFixtureIds?: string[];
  purchasedDownloadFixtureIds?: string[];
  assignedFixtureIds?: string[];
  withinDownloadLimit?: boolean;
} | null;

type GameJson = Omit<
  Game,
  "clientClubIds" | "sharedWithClubIds" | "sharedWithLeagueIds" | "quotaHiddenForClubIds"
> & {
  visibility: Visibility;
  clientClubIds: string[];
  sharedWithClubIds?: string[];
  sharedWithLeagueIds?: string[];
  quotaHiddenForClubIds?: string[];
};

const set = (xs?: string[]) => (xs ? new Set(xs) : undefined);

function toPerson(p: PersonJson): Person | null {
  if (!p) return null;
  return {
    memberships: p.memberships,
    leagueIds: set(p.leagueIds),
    purchasedFixtureIds: set(p.purchasedFixtureIds),
    purchasedDownloadFixtureIds: set(p.purchasedDownloadFixtureIds),
    assignedFixtureIds: set(p.assignedFixtureIds),
    withinDownloadLimit: p.withinDownloadLimit,
  };
}

function toGame(g: GameJson): Game {
  return {
    ...g,
    clientClubIds: new Set(g.clientClubIds),
    sharedWithClubIds: set(g.sharedWithClubIds),
    sharedWithLeagueIds: set(g.sharedWithLeagueIds),
    quotaHiddenForClubIds: set(g.quotaHiddenForClubIds),
  };
}

// JSON imports are loosely typed; the coverage tests below check the shape.
const actions = matrix.actions as Action[];
const personas = matrix.personas as unknown as Record<string, PersonJson>;
const sets = matrix.sets as Record<string, string[]>;
/** Expands "@NAME" shorthands from the matrix's "sets". */
const expand = (list: string[]) =>
  list.flatMap((a) => (a.startsWith("@") ? (sets[a.slice(1)] ?? [a]) : [a]));
const games = matrix.games as unknown as {
  name: string;
  game: GameJson;
  everyone?: string[];
  allow: Record<string, string[]>;
}[];

describe("policy matrix", () => {
  for (const g of games) {
    describe(g.name, () => {
      for (const [personaName, personaJson] of Object.entries(personas)) {
        const allowed = new Set(expand([...(g.everyone ?? []), ...(g.allow[personaName] ?? [])]));
        for (const action of actions) {
          const expected = allowed.has(action);
          it(`${personaName} ${expected ? "can" : "cannot"} ${action}`, () => {
            expect(can(toPerson(personaJson), action, toGame(g.game))).toBe(expected);
          });
        }
      }
    });
  }
});

describe("policy matrix coverage", () => {
  it("covers every role, visibility and action", () => {
    const roles = new Set(
      Object.values(personas).flatMap((p) => (p ? p.memberships.map((m) => m.role) : [])),
    );
    const allRoles: Role[] = [
      "toppa_admin",
      "toppa_staff",
      "toppa_analyst",
      "operator",
      "club_admin",
      "coach",
      "player",
      "league_admin",
    ];
    expect(allRoles.filter((r) => !roles.has(r))).toEqual([]);

    const visibilities = new Set(games.map((g) => g.game.visibility));
    expect(
      ["public", "paid", "club", "private"].filter((v) => !visibilities.has(v as Visibility)),
    ).toEqual([]);

    const granted = new Set(
      games.flatMap((g) => expand([...(g.everyone ?? []), ...Object.values(g.allow).flat()])),
    );
    expect(actions.filter((a) => !granted.has(a))).toEqual([]);
  });

  it("defines sets using only known actions", () => {
    for (const list of Object.values(sets)) for (const a of list) expect(actions).toContain(a);
  });

  it("names only known personas and actions", () => {
    for (const g of games) {
      for (const [name, list] of Object.entries(g.allow)) {
        expect(personas).toHaveProperty(name);
        for (const a of expand(list)) expect(actions).toContain(a);
      }
    }
  });
});
