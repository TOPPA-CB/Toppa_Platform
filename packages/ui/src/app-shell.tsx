import type { ReactNode } from "react";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

/** Product names shown to people (AGENTS.md, "Product names"). */
export type AppName = "Live" | "Analysis Hub" | "Portal";

/** Toppa Live carries the live red; the Hub and Portal use the brand blue. */
const ACCENT: Record<AppName, string> = {
  Live: "var(--live-text)",
  "Analysis Hub": "var(--accent)",
  Portal: "var(--accent)",
};

/** The one shell every app uses: logo, product name and theme switch, then content. */
export function AppShell({ app, children }: { app: AppName; children: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: "calc(var(--space) * 1.5)",
          padding: "calc(var(--space) * 2) calc(var(--space) * 3)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <Logo height={26} />
        <span
          style={{
            border: `1px solid ${ACCENT[app]}`,
            color: ACCENT[app],
            borderRadius: 999,
            padding: "2px 10px",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {app}
        </span>
        <span style={{ flex: 1 }} />
        <ThemeToggle />
      </header>
      <main style={{ flex: 1, padding: "calc(var(--space) * 3)" }}>{children}</main>
    </div>
  );
}
