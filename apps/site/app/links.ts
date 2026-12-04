/**
 * Where the "Sign in" menu sends people. Set per environment; defaults are the local dev ports.
 * Toppa Portal is staff-only and deliberately not listed on the public site.
 */
export const APP_LINKS = [
  {
    label: "Toppa Live",
    detail: "Watch live streams and replays",
    href: process.env.NEXT_PUBLIC_WATCH_URL ?? "http://localhost:3000",
  },
  {
    label: "Toppa Analysis Hub",
    detail: "For coaches and analysts",
    href: process.env.NEXT_PUBLIC_HUB_URL ?? "http://localhost:3001",
  },
] as const;

export const NAV = [
  { label: "Book a demo", href: "/demo" },
  { label: "Help", href: "/help" },
  { label: "Academy", href: "/academy" },
] as const;
