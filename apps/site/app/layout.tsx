import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { RootHtml } from "@toppa/ui";
import "@toppa/ui/tokens.css";
import { SiteHeader } from "./site-header";

export const metadata: Metadata = {
  title: "Toppa",
  description: "Filmed, streamed and analysed school and club sport.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <RootHtml>
      <SiteHeader />
      <main style={{ maxWidth: 960, margin: "0 auto", padding: "calc(var(--space) * 4)" }}>
        {children}
      </main>
      <footer
        style={{
          display: "flex",
          gap: "calc(var(--space) * 2)",
          padding: "calc(var(--space) * 3)",
          color: "var(--muted)",
          borderTop: "1px solid var(--border)",
        }}
      >
        <span>© Toppa</span>
        <Link href="/privacy" style={{ color: "inherit" }}>
          Privacy
        </Link>
        <Link href="/terms" style={{ color: "inherit" }}>
          Terms
        </Link>
      </footer>
    </RootHtml>
  );
}
