import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Playback session: proof that `can("watch")` already said yes for this person and game.
 *
 * Issued ONCE when the viewer presses play (after the database check). While the game runs,
 * the player swaps it for fresh Bunny tokens every few minutes; that swap only checks this
 * signature and expiry, never the database. So a database hiccup on a Saturday can't cut off
 * a paying viewer mid-game. Revoking (e.g. a refund) takes effect at the next press of play.
 */
export interface PlaybackSession {
  userId: string;
  fixtureId: string;
  /** Unix seconds. For a live game: scheduled end + 30 minutes; for a replay: 4 hours. */
  expiresAt: number;
}

const encode = (s: string) => Buffer.from(s).toString("base64url");
const sign = (body: string, secret: string) =>
  createHmac("sha256", secret).update(body).digest("base64url");

function secretOrThrow(secret: string | undefined): string {
  if (!secret || secret.length < 32) {
    throw new Error("PLAYBACK_SESSION_SECRET must be set and at least 32 characters");
  }
  return secret;
}

export function issuePlaybackSession(
  session: PlaybackSession,
  secret = process.env.PLAYBACK_SESSION_SECRET,
): string {
  const body = encode(JSON.stringify(session));
  return `${body}.${sign(body, secretOrThrow(secret))}`;
}

/** Returns the session if the token is genuine and unexpired; otherwise null. */
export function verifyPlaybackSession(
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  secret = process.env.PLAYBACK_SESSION_SECRET,
): PlaybackSession | null {
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(body, secretOrThrow(secret)));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as PlaybackSession;
    if (typeof s.expiresAt !== "number" || s.expiresAt <= nowSeconds) return null;
    if (typeof s.userId !== "string" || typeof s.fixtureId !== "string") return null;
    return s;
  } catch {
    return null;
  }
}

/** Live game: until 30 minutes after the scheduled end. Replay: 4 hours from now. */
export function playbackExpiry(nowSeconds: number, liveUntilSeconds?: number): number {
  return liveUntilSeconds && liveUntilSeconds > nowSeconds
    ? liveUntilSeconds + 30 * 60
    : nowSeconds + 4 * 60 * 60;
}
