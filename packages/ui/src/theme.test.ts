import { describe, expect, it } from "vitest";
import { readThemeChoice, THEME_SCRIPT, themeCookie } from "./theme";

describe("theme cookie", () => {
  it("is shared across every toppa.com.au app", () => {
    expect(themeCookie("dark", "live.toppa.com.au")).toContain("Domain=toppa.com.au");
    expect(themeCookie("dark", "toppa.com.au")).toContain("Secure");
  });

  it("stays on the host elsewhere (previews, localhost) and never trusts look-alikes", () => {
    expect(themeCookie("light", "localhost")).not.toContain("Domain=");
    expect(themeCookie("light", "toppa-live.vercel.app")).not.toContain("Domain=");
    expect(themeCookie("light", "eviltoppa.com.au")).not.toContain("Domain=");
  });

  it("clears the cookie when going back to the device setting", () => {
    expect(themeCookie("device", "localhost")).toMatch(/^toppa-theme=; .*Max-Age=0/);
  });
});

describe("theme script", () => {
  function run(cookie: string) {
    const root = { dataset: {} as DOMStringMap };
    new Function("document", THEME_SCRIPT)({ cookie, documentElement: root });
    return readThemeChoice(root);
  }

  it("applies a saved choice before paint", () => {
    expect(run("a=1; toppa-theme=light")).toBe("light");
    expect(run("toppa-theme=dark")).toBe("dark");
  });

  it("ignores anything that is not light or dark", () => {
    expect(run("")).toBe("device");
    expect(run("toppa-theme=<script>")).toBe("device");
    expect(run("toppa-theme=darkish")).toBe("device");
    expect(run("not-toppa-theme=dark")).toBe("device");
  });
});
