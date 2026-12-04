import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Playback session: proof that `can("watch")` already said yes for this person and game.
 *
 * Issued ONCE when the viewer presses play (after the database check). While the game runs,
 * the player swaps it for fresh Bunny tokens every few minutes; that swap only checks this
 * signature and expiry, never the database. So a database hiccup on a Saturday can't cut off
 * a paying viewer mid-game.
 *
 * `sid` identifies this press of play, so the refresh route can enforce two screens per
 * account and check a fast takedown flag without touching Postgres. Sessions are not tied
 * to an IP address: parents switch from Wi-Fi to 5G mid-game.
 */
export interface PlaybackSession {
  /** Unique per press of play (a UUID). */
  sid: string;
  userId: string;
  fixtureId: string;
  /** Unix seconds. See playbackExpiry(). */
  expiresAt: number;
}

const MIN_SECRET = 32;
const encode = (s: string) => Buffer.from(s).toString("base64url");
const sign = (body: string, secret: string) =>
  createHmac("sha256", secret).update(body).digest("base64url");

function secretOrThrow(secret: string | undefined): string {
  if (!secret || secret.length < MIN_SECRET) {
    throw new Error(`PLAYBACK_SESSION_SECRET must be set and at least ${MIN_SECRET} characters`);
  }
  return secret;
}

function signatureMatches(body: string, mac: string, secret: string): boolean {
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function issuePlaybackSession(
  session: PlaybackSession,
  secret = process.env.PLAYBACK_SESSION_SECRET,
): string {
  const body = encode(JSON.stringify(session));
  return `${body}.${sign(body, secretOrThrow(secret))}`;
}

/**
 * Returns the session if the token is genuine and unexpired; otherwise null.
 * During a secret rotation, tokens signed with PLAYBACK_SESSION_SECRET_PREVIOUS still verify,
 * so nobody watching is cut off when the secret changes.
 */
export function verifyPlaybackSession(
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  secret = process.env.PLAYBACK_SESSION_SECRET,
  previousSecret = process.env.PLAYBACK_SESSION_SECRET_PREVIOUS,
): PlaybackSession | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, mac] = parts as [string, string];
  if (!body || !mac) return null;

  const genuine =
    signatureMatches(body, mac, secretOrThrow(secret)) ||
    (!!previousSecret &&
      previousSecret.length >= MIN_SECRET &&
      signatureMatches(body, mac, previousSecret));
  if (!genuine) return null;

  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as PlaybackSession;
    if (typeof s.expiresAt !== "number" || s.expiresAt <= nowSeconds) return null;
    if (typeof s.sid !== "string" || typeof s.userId !== "string") return null;
    if (typeof s.fixtureId !== "string") return null;
    return s;
  } catch {
    return null;
  }
}

/**
 * Live game: until 3 hours after the scheduled end (rain delays, extra time), and never less
 * than 4 hours from now. Replay: 4 hours from now.
 */
export function playbackExpiry(nowSeconds: number, liveUntilSeconds?: number): number {
  const fourHours = nowSeconds + 4 * 60 * 60;
  return liveUntilSeconds && liveUntilSeconds > nowSeconds
    ? Math.max(liveUntilSeconds + 3 * 60 * 60, fourHours)
    : fourHours;
}
