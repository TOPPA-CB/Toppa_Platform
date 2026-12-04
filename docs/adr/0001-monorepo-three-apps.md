# ADR 0001: One monorepo, separately deployed apps

**Status:** Accepted (4 Dec 2026)

## Context

The earlier build was one Next.js app serving Live, Analysis and Studio through host routing. A bad deploy or crash anywhere took down everything, including paid streams on game day. Separate codebases would mean writing sign-in, the player and the design system several times.

## Decision

One npm-workspaces monorepo with three Next.js apps (`apps/watch`, `apps/hub`, `apps/staff`), each its own Vercel project, sharing packages (`@toppa/ui`, `@toppa/auth`, `@toppa/db`, and one package per outside service). One Supabase project and one sign-in cookie on the shared parent domain.

## Consequences

- A failure or deploy in one app doesn't affect the others; the shared database remains a common dependency.
- Shared code is written once; changes to a package rebuild all three apps, so packages need tests.
- Three Vercel projects to configure (root directory per app).
- Custom client domains (outside `toppa.com.au`) need a cross-domain sign-in handoff later; client sites start on Toppa subdomains.

## Amendment (4 Dec 2026): four apps

The public front door became a fourth app, `apps/site` (ADR 0004), so there are now four Vercel projects: Toppa Live (`apps/watch`), Toppa Analysis Hub (`apps/hub`), Toppa Portal (`apps/staff`) and the Site. The file keeps its original name so links don't break. Outside services share one package, `@toppa/integrations`, with one server-only subpath per service, instead of one package each. Toppa Portal uses its own host-only sign-in cookie with a second factor for staff (see `docs/ARCHITECTURE.md`); Toppa Live and the Hub share the parent-domain cookie.
