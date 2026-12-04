import type { ReactNode } from "react";

/**
 * The <html> and <body> every app's root layout renders. It loads /theme.js before anything
 * paints, so a saved light or dark choice never flashes the other theme first. Each app serves
 * that file from app/theme.js/route.ts (THEME_SCRIPT in ./theme).
 */
export function RootHtml({ children }: { children: ReactNode }) {
  return (
    // theme.js sets data-theme on <html> before React hydrates; that difference is expected.
    <html lang="en-AU" suppressHydrationWarning>
      {/* App Router root layouts render <head> directly; next/head is Pages Router only. */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        {/* Must block: it has to run before first paint. It is tiny and same-origin. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
