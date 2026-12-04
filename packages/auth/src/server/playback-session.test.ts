import { describe, expect, it } from "vitest";
import { issuePlaybackSession, playbackExpiry, verifyPlaybackSession } from "./playback-session";

const SECRET = "test-secret-test-secret-test-secret!!";
const OLD_SECRET = "old-secret-old-secret-old-secret-old!!";
const session = { sid: "s1", userId: "u1", fixtureId: "f1", expiresAt: 2_000 };

describe("playback session", () => {
  it("verifies a genuine, unexpired session without touching the database", () => {
    const token = issuePlaybackSession(session, SECRET);
    expect(verifyPlaybackSession(token, 1_000, SECRET)).toEqual(session);
  });

  it("rejects an expired session", () => {
    const token = issuePlaybackSession(session, SECRET);
    expect(verifyPlaybackSession(token, 2_000, SECRET)).toBeNull();
  });

  it("rejects a tampered session (e.g. swapping in another game)", () => {
    const token = issuePlaybackSession(session, SECRET);
    const [, mac] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...session, fixtureId: "f2" })).toString(
      "base64url",
    );
    expect(verifyPlaybackSession(`${forged}.${mac}`, 1_000, SECRET)).toBeNull();
    expect(verifyPlaybackSession("junk", 1_000, SECRET)).toBeNull();
  });

  it("rejects a token with extra segments", () => {
    const token = issuePlaybackSession(session, SECRET);
    expect(verifyPlaybackSession(`${token}.extra`, 1_000, SECRET)).toBeNull();
  });

  it("keeps sessions signed with the previous secret working during a rotation", () => {
    const old = issuePlaybackSession(session, OLD_SECRET);
    expect(verifyPlaybackSession(old, 1_000, SECRET)).toBeNull();
    expect(verifyPlaybackSession(old, 1_000, SECRET, OLD_SECRET)).toEqual(session);
    expect(verifyPlaybackSession(old, 1_000, SECRET, "too-short")).toBeNull();
  });

  it("refuses to run with a missing or short secret", () => {
    expect(() => issuePlaybackSession(session, "short")).toThrow(/PLAYBACK_SESSION_SECRET/);
  });

  it("covers rain delays and extra time on live games; 4 hours for replays", () => {
    expect(playbackExpiry(1_000, 20_000)).toBe(20_000 + 3 * 3_600);
    expect(playbackExpiry(1_000, 2_000)).toBe(1_000 + 4 * 3_600);
    expect(playbackExpiry(1_000)).toBe(1_000 + 4 * 3_600);
  });
});
