import { describe, expect, it } from "vitest";
import { assetLabel, gameLabel } from "./game-label";

const date = new Date(2026, 4, 9); // 9 May 2026

describe("gameLabel", () => {
  it("builds a standard round label", () => {
    expect(
      gameLabel({
        date,
        sport: "Ru",
        comp: "ISA",
        round: { kind: "round", number: 3 },
        home: { code: "SPX", grade: "1XV" },
        away: { code: "KWS", grade: "1XV" },
        client: "home",
      }),
    ).toBe("260509_Ru_ISA_R03_SPXvKWS_1XV");
  });

  it("uses the client team's grade and marks the other side only when different", () => {
    expect(
      gameLabel({
        date,
        sport: "Ru",
        comp: "ISA",
        round: { kind: "round", number: 1 },
        home: { code: "SPC", grade: "4XV" },
        away: { code: "SPX", grade: "3XV" },
        client: "away",
      }),
    ).toBe("260509_Ru_ISA_R01_SPC-4XVvSPX_3XV");
  });

  it("falls back to the home team's grade when there is no client", () => {
    expect(
      gameLabel({
        date,
        sport: "Ru",
        comp: "ISA",
        round: { kind: "trial", number: 2 },
        home: { code: "AUG", grade: "16A" },
        away: { code: "ISA", grade: "16B" },
      }),
    ).toBe("260509_Ru_ISA_T02_AUGvISA-16B_16A");
  });

  it("handles finals and repeat suffixes", () => {
    expect(
      gameLabel({
        date,
        sport: "Ru",
        comp: "ISA",
        round: { kind: "final", code: "GF" },
        home: { code: "SPX", grade: "1XV" },
        away: { code: "SGC", grade: "1XV" },
        client: "home",
        repeat: { kind: "G", number: 2 },
      }),
    ).toBe("260509_Ru_ISA_GF_SPXvSGC_1XV_G2");
  });

  it("rejects codes that would break the label", () => {
    expect(() =>
      gameLabel({
        date,
        sport: "Ru",
        comp: "ISA",
        round: { kind: "round", number: 1 },
        home: { code: "S P X", grade: "1XV" },
        away: { code: "KWS", grade: "1XV" },
      }),
    ).toThrow(/team code/);
  });
});

describe("assetLabel", () => {
  it("appends role and part only when given", () => {
    expect(assetLabel("260509_Ru_ISA_R03_SPXvKWS_1XV")).toBe("260509_Ru_ISA_R03_SPXvKWS_1XV");
    expect(assetLabel("260509_Ru_ISA_R03_SPXvKWS_1XV", "CLEAN", "H1a")).toBe(
      "260509_Ru_ISA_R03_SPXvKWS_1XV_CLEAN_H1a",
    );
  });
});
