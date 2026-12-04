// Security headers every app sends, written once (AGENTS.md rule 1). Plain JavaScript so each
// app's next.config.ts can load it directly.

// Content-Security-Policy for pages built ahead of time. Next.js can only add per-request
// nonces to dynamically rendered pages, so static pages must allow its inline bootstrap
// scripts ('unsafe-inline'); see node_modules/next/dist/docs/app/guides/content-security-policy.md,
// "Without Nonces". The site has no sign-in, user content or third-party scripts, so this is
// safe there. Toppa Live, the Hub and the Portal switch to the nonce policy in proxy.ts
// (docs/ARCHITECTURE.md, "Content-Security-Policy") and then pass { staticCsp: false }.
export const STATIC_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

/**
 * @param {{ noindex?: boolean; staticCsp?: boolean }} [options]
 *   noindex: keep search engines out (Toppa Portal).
 *   staticCsp: send STATIC_CSP. Set false once the app's proxy.ts sends the nonce policy;
 *   two Content-Security-Policy headers would both apply and block each other's scripts.
 * @returns {{ source: string; headers: { key: string; value: string }[] }[]}
 */
export function securityHeaders({ noindex = false, staticCsp = true } = {}) {
  const headers = [
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ];
  if (staticCsp) headers.push({ key: "Content-Security-Policy", value: STATIC_CSP });
  if (noindex) headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
  return [{ source: "/:path*", headers }];
}
