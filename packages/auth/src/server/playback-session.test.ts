import { describe, expect, it } from "vitest";
import { issuePlaybackSession, playbackExpiry, verifyPlaybackSession } from "./playback-session";

const SECRET = "test-secret-test-secret-test-secret!!";
const session = { userId: "u1", fixtureId: "f1", expiresAt: 2_000 };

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

  it("refuses to run with a missing or short secret", () => {
    expect(() => issuePlaybackSession(session, "short")).toThrow(/PLAYBACK_SESSION_SECRET/);
  });

  it("lasts until 30 minutes after a live game ends, or 4 hours for a replay", () => {
    expect(playbackExpiry(1_000, 5_000)).toBe(5_000 + 1_800);
    expect(playbackExpiry(1_000)).toBe(1_000 + 14_400);
  });
});
