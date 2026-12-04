/**
 * The one access check (AGENTS.md rule 2). Every app asks the same question:
 * "can this person do this to this game?"
 *
 * This is the policy in code. Slice 0 mirrors it in Postgres row-level security so the
 * database never sends data the person isn't allowed to have. Deny by default: anything
 * not explicitly allowed below is refused.
 */

export type Role =
  | "toppa_admin"
  | "toppa_staff"
  | "toppa_analyst"
  | "operator"
  | "club_admin"
  | "coach"
  | "player"
  | "league_admin";

export type Action =
  | "watch" // play the game in Watch
  | "review" // open the game in the Hub (codes, playlists)
  | "code" // import or edit analysis codes
  | "download" // download the joined game file
  | "download_original" // download camera originals (staff only)
  | "manage"; // edit the fixture, upload, change visibility

export type Visibility = "public" | "paid" | "club" | "private";

export interface Membership {
  role: Role;
  /** Club the role belongs to; empty for Toppa roles. */
  clubId?: string;
  /** League the role belongs to (league_admin). */
  leagueId?: string;
}

export interface Person {
  memberships: Membership[];
  /** Fixture IDs this person has bought (game, tournament, season or finals pass resolved). */
  purchasedFixtureIds?: ReadonlySet<string>;
  /** Operator job assignments, as fixture IDs. */
  assignedFixtureIds?: ReadonlySet<string>;
}

export interface Game {
  fixtureId: string;
  visibility: Visibility;
  homeClubId?: string;
  awayClubId?: string;
  /** Leagues a club has shared this game with. */
  sharedWithLeagueIds?: ReadonlySet<string>;
}

const TOPPA_ROLES: ReadonlySet<Role> = new Set(["toppa_admin", "toppa_staff", "toppa_analyst"]);

function inGame(m: Membership, game: Game): boolean {
  return m.clubId !== undefined && (m.clubId === game.homeClubId || m.clubId === game.awayClubId);
}

export function can(person: Person | null, action: Action, game: Game): boolean {
  const memberships = person?.memberships ?? [];
  const has = (pred: (m: Membership) => boolean) => memberships.some(pred);

  if (has((m) => m.role === "toppa_admin")) return true;

  switch (action) {
    case "watch": {
      if (game.visibility === "public") return true;
      if (has((m) => TOPPA_ROLES.has(m.role))) return true;
      if (game.visibility === "paid" && person?.purchasedFixtureIds?.has(game.fixtureId)) {
        return true;
      }
      if (game.visibility === "club") return has((m) => inGame(m, game));
      // OPEN (Toppa to confirm): do the clubs' own members watch paid games free?
      // Until decided, only their coaches and admins do; everyone else buys a pass.
      if (game.visibility === "paid") {
        return has((m) => (m.role === "coach" || m.role === "club_admin") && inGame(m, game));
      }
      // private: Toppa staff and the clubs' coaches and admins only
      return has((m) => (m.role === "coach" || m.role === "club_admin") && inGame(m, game));
    }
    case "review":
      return has(
        (m) =>
          TOPPA_ROLES.has(m.role) ||
          (["coach", "club_admin", "player"].includes(m.role) && inGame(m, game)) ||
          (m.role === "league_admin" &&
            m.leagueId !== undefined &&
            (game.sharedWithLeagueIds?.has(m.leagueId) ?? false)),
      );
    case "code":
      return has(
        (m) =>
          m.role === "toppa_analyst" ||
          ((m.role === "coach" || m.role === "club_admin") && inGame(m, game)),
      );
    case "download":
      return has(
        (m) =>
          TOPPA_ROLES.has(m.role) ||
          ((m.role === "coach" || m.role === "club_admin") && inGame(m, game)),
      );
    case "download_original":
      return has((m) => m.role === "toppa_staff");
    case "manage":
      return (
        has((m) => m.role === "toppa_staff") ||
        (has((m) => m.role === "operator") &&
          (person?.assignedFixtureIds?.has(game.fixtureId) ?? false))
      );
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}
