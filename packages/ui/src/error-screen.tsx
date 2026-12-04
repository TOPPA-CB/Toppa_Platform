/**
 * The one "something went wrong" screen every app shows when a page fails. Rendered by each
 * app's error.tsx and global-error.tsx (which must be Client Components). Inline styles only:
 * global-error replaces the root layout, so the shared stylesheet may not be loaded. Each colour
 * falls back to the brand value via light-dark(), so it still follows light or dark mode.
 */
export function ErrorScreen({
  product,
  error,
  retry,
}: {
  /** Product name people see, e.g. "Toppa Live". */
  product: string;
  error: unknown;
  retry: () => void;
}) {
  // Server errors arrive with only a digest (no details), which support can match to logs.
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;
  const muted = "var(--muted, light-dark(#5b6570, #a3abb3))";
  return (
    <main
      role="alert"
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        colorScheme: "light dark",
        background: "var(--bg, light-dark(#ffffff, #1e2124))",
        color: "var(--text, light-dark(#1e2124, #f5f7fa))",
        fontFamily:
          'var(--font-sans, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif)',
      }}
    >
      <div style={{ maxWidth: 420, textAlign: "center" }}>
        <p style={{ fontWeight: 700, margin: 0 }}>{product}</p>
        <h1 style={{ fontSize: 22, margin: "16px 0 8px" }}>Something went wrong</h1>
        <p style={{ color: muted, margin: "0 0 24px" }}>
          This page hit a problem. Nothing else is affected. Please try again.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{
            background: "var(--accent, light-dark(#0052cc, #0899f7))",
            color: "var(--on-accent, light-dark(#ffffff, #1e2124))",
            border: 0,
            borderRadius: 10,
            padding: "10px 20px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Try again
        </button>
        {digest ? (
          <p style={{ color: muted, fontSize: 12, marginTop: 24 }}>Reference: {digest}</p>
        ) : null}
      </div>
    </main>
  );
}
