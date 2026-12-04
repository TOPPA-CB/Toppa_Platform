# ADR 0004: The public site is a separate, isolated app

**Status:** Accepted (4 Dec 2026)

## Context

Toppa needs a simple public front door at `toppa.com.au`, like Hudl's: what Toppa does, who it's for, a way to book a demo, help, and a way into the right app. The earlier build mixed marketing pages into the same app as streaming and analysis, so a problem in one could affect the others. Toppa's rule is that an error in any one part must never take down the whole system.

## Decision

- A fourth app, `apps/site`, deployed as its own Vercel project on `toppa.com.au`.
- Pages: Home, Book a demo, Help, Privacy, Terms, and Toppa Academy as an empty shell to be built later. Nothing more.
- A "Sign in" menu goes to Toppa Live and Toppa Analysis Hub only (not the Portal). The site never signs anyone in itself.
- Static pages and links only: no database, no sign-in, no video, no payments. The Book a demo form posts to the site's own small route, which creates a lead in Monday; if it fails, only the form shows an error.
- Lint blocks `apps/site` from importing anything but `@toppa/ui`, and blocks Supabase and Stripe libraries.

## Consequences

- A crash or bad deploy on the site affects only `toppa.com.au`; Watch, Hub and Staff keep running, and none of them depend on the site.
- The site shares the design system, so it looks like the apps.
- Content comes from the redesigned landing page and Help accordion on the old repo's `cursor/local-lead-ux-backup` branch, trimmed to these pages.
