export const STATIC_CSP: string;
export function securityHeaders(options?: { noindex?: boolean; staticCsp?: boolean }): {
  source: string;
  headers: { key: string; value: string }[];
}[];
