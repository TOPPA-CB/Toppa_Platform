# ADR 0002: Access is decided once, in the database

**Status:** Accepted (4 Dec 2026)

## Context

In the earlier build, a public database policy sent Bunny video IDs to every visitor and the watch page hid them in the browser, so anyone could bypass the paywall. Live streams were created public, skipping token checks.

## Decision

- One policy function, `can(person, action, game)`, in `packages/auth`, deny by default, unit-tested.
- Postgres row-level security implements the same policy. Public views expose only safe columns; video IDs are never in them.
- Video plays only through short-lived signed URLs issued by a server route after `can()`.
- Payments unlock only from a verified Stripe webhook with a successful payment, processed once.

## Consequences

- Every new table needs RLS policies and a test before it's used.
- Watch pages fetch playback links from the server, not from the database directly.
- Changes to who-can-see-what are made in one place and reviewed carefully.
