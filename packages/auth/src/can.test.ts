import { describe, expect, it } from "vitest";
import { can, type Game, type Person } from "./can";

const game = (visibility: Game["visibility"]): Game => ({
  fixtureId: "f1",
  visibility,
  homeClubId: "spx",
  awayClubId: "kws",
  sharedWithLeagueIds: new Set(["isa"]),
});

const person = (p: Partial<Person> & Pick<Person, "memberships">): Person => p;
const coach = (clubId: string) => person({ memberships: [{ role: "coach", clubId }] });

describe("can()", () => {
  it("lets anyone watch a public game, including signed-out viewers", () => {
    expect(can(null, "watch", game("public"))).toBe(true);
  });

  it("never lets a signed-out viewer watch a paid game", () => {
    expect(can(null, "watch", game("paid"))).toBe(false);
  });

  it("lets a buyer watch the paid game they bought, and nothing else", () => {
    const buyer = person({ memberships: [], purchasedFixtureIds: new Set(["f1"]) });
    expect(can(buyer, "watch", game("paid"))).toBe(true);
    expect(can(buyer, "watch", { ...game("paid"), fixtureId: "f2" })).toBe(false);
    expect(can(buyer, "review", game("paid"))).toBe(false);
  });

  it("keeps private games to the two clubs' coaches and Toppa staff", () => {
    expect(can(coach("spx"), "watch", game("private"))).toBe(true);
    expect(can(coach("other"), "watch", game("private"))).toBe(false);
    expect(
      can(person({ memberships: [{ role: "player", clubId: "spx" }] }), "watch", game("private")),
    ).toBe(false);
  });

  it("lets a league see only games shared with it", () => {
    const isa = person({ memberships: [{ role: "league_admin", leagueId: "isa" }] });
    const other = person({ memberships: [{ role: "league_admin", leagueId: "cas" }] });
    expect(can(isa, "review", game("club"))).toBe(true);
    expect(can(other, "review", game("club"))).toBe(false);
  });

  it("limits original downloads to Toppa staff", () => {
    expect(can(coach("spx"), "download", game("club"))).toBe(true);
    expect(can(coach("spx"), "download_original", game("club"))).toBe(false);
    expect(
      can(person({ memberships: [{ role: "toppa_staff" }] }), "download_original", game("club")),
    ).toBe(true);
  });

  it("lets an operator manage only the fixtures they are assigned to", () => {
    const op = person({ memberships: [{ role: "operator" }], assignedFixtureIds: new Set(["f1"]) });
    expect(can(op, "manage", game("club"))).toBe(true);
    expect(can(op, "manage", { ...game("club"), fixtureId: "f2" })).toBe(false);
  });
});
