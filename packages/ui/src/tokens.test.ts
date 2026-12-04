import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Every colour token is light-dark(<light>, <dark>). This test reads tokens.css itself, so the
// stylesheet stays the one home for the colours and nobody can add an unreadable pair.
const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const tokens = new Map<string, { light: string; dark: string }>();
for (const m of css.matchAll(/--([\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/gi)) {
  tokens.set(m[1]!, { light: m[2]!, dark: m[3]! });
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// WCAG AA: 4.5 for text, 3 for shapes people need to see (live dot, focus ring).
const TEXT = 4.5;
const SHAPE = 3;
const PAIRS: [fg: string, bg: string, min: number][] = [
  ["text", "bg", TEXT],
  ["text", "surface", TEXT],
  ["text", "surface-2", TEXT],
  ["muted", "bg", TEXT],
  ["muted", "surface", TEXT],
  ["accent", "bg", TEXT],
  ["accent", "surface", TEXT],
  ["on-accent", "accent", TEXT],
  ["live-text", "bg", TEXT],
  ["live-text", "surface", TEXT],
  ["live", "bg", SHAPE],
  ["live", "surface", SHAPE],
];

describe("design tokens", () => {
  it("defines every colour for both themes", () => {
    for (const [fg, bg] of PAIRS) {
      expect(tokens.has(fg), `--${fg}`).toBe(true);
      expect(tokens.has(bg), `--${bg}`).toBe(true);
    }
  });

  for (const theme of ["light", "dark"] as const) {
    it.each(PAIRS)(`${theme}: --%s on --%s is readable`, (fg, bg, min) => {
      const ratio = contrast(tokens.get(fg)![theme], tokens.get(bg)![theme]);
      expect(ratio, `${fg} on ${bg} in ${theme} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
    });
  }
});
