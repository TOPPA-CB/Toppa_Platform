import type { SupabaseClient } from "@supabase/supabase-js";
import type { Action } from "../access";

/**
 * Asks the database whether the signed-in person may do `action` to a game. The rules live
 * only in `public.can()` (ADR 0006), so a page, a route and row-level security always agree.
 * Any error counts as "no": deny by default.
 */
export async function can(
  supabase: SupabaseClient,
  action: Action,
  fixtureId: string,
  ownerClubId?: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("can", {
    p_action: action,
    p_fixture: fixtureId,
    p_owner_club: ownerClubId ?? null,
  });
  return !error && data === true;
}

export interface HubGame {
  fixtureId: string;
  /** Club over its storage hours: show a greyed-out card with a padlock, no playback. */
  locked: boolean;
}

/** Games for the signed-in person's Analysis Hub, including locked ones. */
export async function hubGames(supabase: SupabaseClient): Promise<HubGame[]> {
  const { data, error } = await supabase.rpc("hub_games");
  if (error || !Array.isArray(data)) return [];
  return (data as { fixture_id: string; locked: boolean }[]).map((r) => ({
    fixtureId: r.fixture_id,
    locked: r.locked,
  }));
}
