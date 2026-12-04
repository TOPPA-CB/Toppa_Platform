/**
 * The one "something went wrong" screen every app shows when a page fails. Rendered by each
 * app's error.tsx and global-error.tsx (which must be Client Components). Inline styles only:
 * global-error replaces the root layout, so the shared stylesheet may not be loaded.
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
  return (
    <main
      role="alert"
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "#0b0b0c",
        color: "#f5f5f7",
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div style={{ maxWidth: 420, textAlign: "center" }}>
        <p style={{ letterSpacing: "0.04em", fontWeight: 700, margin: 0 }}>{product}</p>
        <h1 style={{ fontSize: 22, margin: "16px 0 8px" }}>Something went wrong</h1>
        <p style={{ color: "#a1a1aa", margin: "0 0 24px" }}>
          This page hit a problem. Nothing else is affected. Please try again.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{
            background: "#f5f5f7",
            color: "#0b0b0c",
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
          <p style={{ color: "#a1a1aa", fontSize: 12, marginTop: 24 }}>Reference: {digest}</p>
        ) : null}
      </div>
    </main>
  );
}
