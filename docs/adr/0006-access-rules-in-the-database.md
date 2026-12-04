# ADR 0006: Access rules live only in the database

**Status:** Accepted (4 Dec 2026). Supersedes the TypeScript `can()` described in ADR 0005.

## Context

The access rules were written in TypeScript (`can.ts`) and were going to be rewritten in SQL for row-level security, with a shared test matrix to catch drift. Two copies meant every rule change was made twice, and the database copy, the one that actually protects data, was the one not yet tested.

## Decision

- The rules are one Postgres function, `public.can(action, fixture, owner_club)`, in `supabase/migrations/20261204000100_access.sql`. Row-level security policies call it.
- Server code asks it through `can()` in `@toppa/auth/server` (a database call). The UI asks the same function; there is no TypeScript copy, not even for showing or hiding buttons.
- The policy matrix (`packages/auth/test/policy-matrix.json`) runs against the real function in an in-memory Postgres (PGlite) on every `npm run check` and in CI.
- Constraints the rules depend on are enforced in the database too: at most 5 free Toppa Live seats per club, exactly one Super Admin per club, seats only for coaches and club admins.

## Consequences

- One copy of every rule; changing a rule means changing the migration and the matrix in the same pull request.
- A page that needs many answers should ask once for a list (e.g. `hub_games()`) rather than calling `can()` per game.
- Amended after the second review (4 Dec 2026): row-level security on `fixtures` and `hub_games()` use set-based versions of the rules, because calling `can()` once per row is too slow on long lists. The rules still have one home (the migration), and the test suite proves for every persona and game that the set-based versions return exactly what `can()` allows. Admin and staff powers now also require MFA (`aal2`) inside the database.
- Live playback doesn't call `can()` repeatedly: it's checked once at play, then a signed playback session keeps the stream alive (see `ARCHITECTURE.md`, "Video").
