import { describe, expect, it } from "vitest";
import { assetLabel, dateCode, gameLabel, type GameLabelInput } from "./game-label";

const base: GameLabelInput = {
  date: "2026-05-09",
  sport: "Ru",
  comp: "ISA",
  round: { kind: "round", number: 3 },
  home: { code: "SPX", grade: "1XV" },
  away: { code: "KWS", grade: "1XV" },
  client: "home",
};

describe("gameLabel", () => {
  it("builds a standard round label", () => {
    expect(gameLabel(base)).toBe("260509_Ru_ISA_R03_SPXvKWS_1XV");
  });

  it("uses the client team's grade and marks the other side only when different", () => {
    expect(
      gameLabel({
        ...base,
        round: { kind: "round", number: 1 },
        home: { code: "SPC", grade: "4XV" },
        away: { code: "SPX", grade: "3XV" },
        client: "away",
      }),
    ).toBe("260509_Ru_ISA_R01_SPC-4XVvSPX_3XV");
  });

  it.each(["both", "none", undefined] as const)(
    "uses the home team's grade when client is %s",
    (client) => {
      expect(
        gameLabel({
          ...base,
          round: { kind: "trial", number: 2 },
          home: { code: "AUG", grade: "16A" },
          away: { code: "ISA", grade: "16B" },
          client,
        }),
      ).toBe("260509_Ru_ISA_T02_AUGvISA-16B_16A");
    },
  );

  it("handles finals and repeat suffixes", () => {
    expect(
      gameLabel({
        ...base,
        round: { kind: "final", code: "GF" },
        away: { code: "SGC", grade: "1XV" },
        repeat: { kind: "G", number: 2 },
      }),
    ).toBe("260509_Ru_ISA_GF_SPXvSGC_1XV_G2");
  });

  it("rejects codes that would break the label", () => {
    expect(() => gameLabel({ ...base, home: { code: "S P X", grade: "1XV" } })).toThrow(
      /team code/,
    );
  });
});

describe("dateCode", () => {
  it("never shifts the date, whatever the server's time zone", () => {
    // A 9am Saturday game in Sydney is still Friday in UTC; the label must say Saturday.
    expect(dateCode("2026-05-09")).toBe("260509");
  });

  it.each(["2026-5-9", "09/05/2026", "2026-13-01", "2026-05-32", ""])("rejects %j", (bad) => {
    expect(() => dateCode(bad)).toThrow(/calendar date/);
  });
});

describe("assetLabel", () => {
  it("appends role and part only when given", () => {
    expect(assetLabel("260509_Ru_ISA_R03_SPXvKWS_1XV")).toBe("260509_Ru_ISA_R03_SPXvKWS_1XV");
    expect(assetLabel("260509_Ru_ISA_R03_SPXvKWS_1XV", "CLEAN", "H1a")).toBe(
      "260509_Ru_ISA_R03_SPXvKWS_1XV_CLEAN_H1a",
    );
  });

  it("rejects a part that would break the filename", () => {
    expect(() => assetLabel("260509_Ru_ISA_R03_SPXvKWS_1XV", "CAM", "H1/a")).toThrow(/part/);
  });
});
