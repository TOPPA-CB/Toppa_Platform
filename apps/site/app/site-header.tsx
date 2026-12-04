import Link from "next/link";
import { APP_LINKS, NAV } from "./links";

/** Header for the public site: Toppa mark, a few links, and the Sign in menu. */
export function SiteHeader() {
  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        gap: "calc(var(--space) * 3)",
        padding: "calc(var(--space) * 2) calc(var(--space) * 3)",
        borderBottom: "1px solid #26262b",
      }}
    >
      <Link href="/" style={{ color: "inherit", textDecoration: "none" }}>
        <strong style={{ letterSpacing: "0.04em" }}>TOPPA</strong>
      </Link>
      <nav style={{ display: "flex", gap: "calc(var(--space) * 2)", flex: 1 }}>
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} style={{ color: "var(--brand-muted)" }}>
            {item.label}
          </Link>
        ))}
      </nav>
      <details style={{ position: "relative" }}>
        <summary style={{ cursor: "pointer", listStyle: "none" }}>Sign in</summary>
        <ul
          style={{
            position: "absolute",
            right: 0,
            marginTop: "var(--space)",
            padding: "var(--space)",
            minWidth: 240,
            listStyle: "none",
            background: "var(--brand-surface)",
            border: "1px solid #26262b",
            borderRadius: "var(--radius)",
          }}
        >
          {APP_LINKS.map((app) => (
            <li key={app.label} style={{ padding: "var(--space)" }}>
              <a href={app.href} style={{ color: "inherit", textDecoration: "none" }}>
                <div>{app.label}</div>
                <small style={{ color: "var(--brand-muted)" }}>{app.detail}</small>
              </a>
            </li>
          ))}
        </ul>
      </details>
    </header>
  );
}
