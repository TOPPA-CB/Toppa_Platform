export function securityHeaders(options?: { noindex?: boolean }): {
  source: string;
  headers: { key: string; value: string }[];
}[];
