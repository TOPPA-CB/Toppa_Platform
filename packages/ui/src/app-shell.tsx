import type { ReactNode } from "react";

/** Product names shown to people (AGENTS.md, "Product names"). */
export type AppName = "Live" | "Analysis Hub" | "Portal";

const ACCENT: Record<AppName, string> = {
  Live: "var(--brand-live)",
  "Analysis Hub": "var(--brand-hub)",
  Portal: "var(--brand-staff)",
};

/** The one shell every app uses: header with the Toppa mark and app name, then content. */
export function AppShell({ app, children }: { app: AppName; children: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: "calc(var(--space) * 1.5)",
          padding: "calc(var(--space) * 2) calc(var(--space) * 3)",
          borderBottom: "1px solid #26262b",
        }}
      >
        <strong style={{ letterSpacing: "0.04em" }}>TOPPA</strong>
        <span
          style={{
            border: `1px solid ${ACCENT[app]}`,
            color: ACCENT[app],
            borderRadius: "var(--radius)",
            padding: "2px 8px",
            fontSize: 13,
          }}
        >
          {app}
        </span>
      </header>
      <main style={{ flex: 1, padding: "calc(var(--space) * 3)" }}>{children}</main>
    </div>
  );
}
