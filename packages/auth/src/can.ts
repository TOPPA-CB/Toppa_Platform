/**
 * The one access check (AGENTS.md rule 2). Every app asks the same question:
 * "can this person do this to this game?"
 *
 * This is the policy in code. Postgres row-level security mirrors it, and both are tested
 * against the same matrix (`packages/auth/test/policy-matrix.json`). Deny by default:
 * anything not explicitly allowed below is refused.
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
  | "watch" // play the game in Toppa Live
  | "review" // open the game's footage in the Analysis Hub
  | "read_analysis" // see one club's codes, playlists and notes for the game
  | "write_analysis" // import or edit that club's codes
  | "download" // download the joined game file
  | "download_original" // download camera originals (Toppa staff only)
  | "manage_fixture" // edit the fixture, visibility, clients and sharing (Toppa staff only)
  | "upload_asset" // upload files for the game (assigned operator, within the upload window)
  | "score_live"; // send scoring events (assigned operator, within the live window)

export type Visibility = "public" | "paid" | "club" | "private";

export interface Membership {
  role: Role;
  /** Club the role belongs to; empty for Toppa roles. */
  clubId?: string;
  /** League the role belongs to (league_admin only). */
  leagueId?: string;
  /**
   * Free Toppa Live seat for paid games (coach or club_admin only). Each club gives out at
   * most 5; the database enforces the cap.
   */
  liveSeat?: boolean;
}

/** Most free Toppa Live seats a club can hand to its coaches and admins. */
export const MAX_FREE_LIVE_SEATS_PER_CLUB = 5;

export interface Person {
  memberships: Membership[];
  /** Leagues the person's clubs belong to. */
  leagueIds?: ReadonlySet<string>;
  /** Fixtures bought to watch (game, tournament, season or finals pass, already resolved). */
  purchasedFixtureIds?: ReadonlySet<string>;
  /** Fixtures bought as a paid download (also lets the buyer watch). */
  purchasedDownloadFixtureIds?: ReadonlySet<string>;
  /** Operator job assignments, as fixture IDs. */
  assignedFixtureIds?: ReadonlySet<string>;
  /** Whether the person's club still has downloads left in its package (computed server-side). */
  withinDownloadLimit?: boolean;
}

export interface Game {
  fixtureId: string;
  visibility: Visibility;
  /**
   * Clubs Toppa was booked to film this game for. Only these clubs get footage, analysis and
   * downloads; sometimes it's one team, sometimes both.
   */
  clientClubIds: ReadonlySet<string>;
  /** Clubs a client club has shared the footage with (review only, never analysis). */
  sharedWithClubIds?: ReadonlySet<string>;
  /** Leagues a client club has shared the footage with. */
  sharedWithLeagueIds?: ReadonlySet<string>;
  /** Whose analysis is being read or written (read_analysis / write_analysis only). */
  analysisOwnerClubId?: string;
  /** Taken down (e.g. child-safety request): only Toppa admin and staff can reach it. */
  isWithdrawn?: boolean;
  /** Clubs over their storage hours after the 7-day grace: hidden from their Analysis Hub. */
  quotaHiddenForClubIds?: ReadonlySet<string>;
  /** Between call time and full time (score_live). */
  liveWindowOpen?: boolean;
  /** From call time until the upload deadline (upload_asset). */
  uploadWindowOpen?: boolean;
}

const TOPPA_ROLES: ReadonlySet<Role> = new Set(["toppa_admin", "toppa_staff", "toppa_analyst"]);

const isClubStaff = (m: Membership) => m.role === "coach" || m.role === "club_admin";
const has = (set: ReadonlySet<string> | undefined, value: string | undefined) =>
  value !== undefined && (set?.has(value) ?? false);

export function can(person: Person | null, action: Action, game: Game): boolean {
  const ms = person?.memberships ?? [];
  const any = (pred: (m: Membership) => boolean) => ms.some(pred);
  const isAdmin = any((m) => m.role === "toppa_admin");
  const isStaff = any((m) => m.role === "toppa_staff");

  // A withdrawn game is quarantined: only Toppa admin and staff get in, whatever its
  // visibility, and they keep only their normal permissions.
  if (game.isWithdrawn && !isAdmin && !isStaff) return false;
  if (isAdmin) return true;

  const isToppa = any((m) => TOPPA_ROLES.has(m.role));
  const inClient = (m: Membership) => has(game.clientClubIds, m.clubId);
  // Analysis Hub access for a club member: their club is a client and not hidden over quota.
  const hubClient = (m: Membership) => inClient(m) && !has(game.quotaHiddenForClubIds, m.clubId);
  const assignedOperator =
    any((m) => m.role === "operator") && has(person?.assignedFixtureIds, game.fixtureId);

  switch (action) {
    case "watch": {
      if (game.visibility === "public" || isToppa) return true;
      if (game.visibility === "paid") {
        const bought =
          has(person?.purchasedFixtureIds, game.fixtureId) ||
          has(person?.purchasedDownloadFixtureIds, game.fixtureId);
        // A client club's coaches and admins holding one of its 5 free seats watch free;
        // everyone else (players, parents, other staff) buys a pass.
        return bought || any((m) => isClubStaff(m) && inClient(m) && m.liveSeat === true);
      }
      if (game.visibility === "club") return any((m) => m.clubId !== undefined && inClient(m));
      return any((m) => isClubStaff(m) && inClient(m)); // private
    }
    case "review":
      // Players are left out until the Stage 5 privacy sign-off.
      return (
        isToppa ||
        any(
          (m) =>
            isClubStaff(m) &&
            (hubClient(m) ||
              has(game.sharedWithClubIds, m.clubId) ||
              [...(person?.leagueIds ?? [])].some((l) => has(game.sharedWithLeagueIds, l))),
        ) ||
        any((m) => m.role === "league_admin" && has(game.sharedWithLeagueIds, m.leagueId))
      );
    case "read_analysis":
      return (
        isStaff ||
        any((m) => m.role === "toppa_analyst") ||
        any((m) => isClubStaff(m) && hubClient(m) && m.clubId === game.analysisOwnerClubId)
      );
    case "write_analysis":
      return (
        any((m) => m.role === "toppa_analyst") ||
        any((m) => isClubStaff(m) && hubClient(m) && m.clubId === game.analysisOwnerClubId)
      );
    case "download":
      return (
        isToppa ||
        has(person?.purchasedDownloadFixtureIds, game.fixtureId) ||
        (person?.withinDownloadLimit === true && any((m) => isClubStaff(m) && hubClient(m)))
      );
    case "download_original":
    case "manage_fixture":
      return isStaff;
    case "upload_asset":
      return isStaff || (assignedOperator && game.uploadWindowOpen === true);
    case "score_live":
      return isStaff || (assignedOperator && game.liveWindowOpen === true);
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}
