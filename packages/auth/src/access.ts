/**
 * Names used by the access rules. The rules themselves live in ONE place: the database
 * function `public.can()` in supabase/migrations/20261204000100_access.sql (ADR 0006).
 * Server code asks it through `can()` in `@toppa/auth/server`; nothing re-implements it.
 */

export const ROLES = [
  "toppa_admin",
  "toppa_staff",
  "toppa_analyst",
  "operator",
  "club_admin",
  "coach",
  "player",
  "league_admin",
] as const;
export type Role = (typeof ROLES)[number];

export const ACTIONS = [
  "watch", // play the game in Toppa Live
  "review", // open the game's footage in the Analysis Hub
  "read_analysis", // see one club's codes, playlists and notes for the game
  "write_analysis", // import or edit that club's codes
  "download", // download the joined game file
  "download_original", // download camera originals (Toppa staff only)
  "manage_fixture", // edit the fixture, visibility, clients and sharing (Toppa staff only)
  "upload_asset", // upload files (assigned operator, within the upload window)
  "score_live", // send scoring events (assigned operator, within the live window)
] as const;
export type Action = (typeof ACTIONS)[number];

export const VISIBILITIES = ["public", "paid", "club", "private"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/** Most free Toppa Live seats a club's Super Admin can hand out (enforced in the database). */
export const MAX_FREE_LIVE_SEATS_PER_CLUB = 5;
