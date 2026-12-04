import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Supabase client for server components and route handlers. Toppa Live and the Hub share one
 * sign-in because their cookie is set on the shared parent domain
 * (AUTH_COOKIE_DOMAIN=".toppa.com.au"). Toppa Portal leaves AUTH_COOKIE_DOMAIN unset, so its
 * cookie is host-only and a customer session can never open it. Locally it is left unset.
 */
export async function getServerSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key)
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");

  const cookieStore = await cookies();
  const domain = process.env.AUTH_COOKIE_DOMAIN || undefined;

  return createServerClient(url, key, {
    cookieOptions: { domain, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a server component: cookies are read-only there; the proxy refreshes them.
        }
      },
    },
  });
}

export { can, canManageClub, hubGames, type HubGame } from "./can";
export {
  issuePlaybackSession,
  playbackExpiry,
  verifyPlaybackSession,
  type PlaybackSession,
} from "./playback-session";
