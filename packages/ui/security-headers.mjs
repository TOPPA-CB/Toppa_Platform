// Security headers every app sends, written once (AGENTS.md rule 1). Plain JavaScript so each
// app's next.config.ts can load it directly. Content-Security-Policy for scripts arrives with
// sign-in (it needs per-request nonces); until then pages can't be framed by other sites.

/**
 * @param {{ noindex?: boolean }} [options] noindex: keep search engines out (Toppa Portal).
 * @returns {{ source: string; headers: { key: string; value: string }[] }[]}
 */
export function securityHeaders({ noindex = false } = {}) {
  const headers = [
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ];
  if (noindex) headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
  return [{ source: "/:path*", headers }];
}
