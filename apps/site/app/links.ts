/** Where the "Sign in" menu sends people. Set per environment; defaults are the local dev ports. */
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
  {
    label: "Toppa Staff",
    detail: "Ops, MCR and repository",
    href: process.env.NEXT_PUBLIC_STAFF_URL ?? "http://localhost:3002",
  },
] as const;

export const NAV = [
  { label: "Book a demo", href: "/demo" },
  { label: "Help", href: "/help" },
  { label: "Academy", href: "/academy" },
] as const;
