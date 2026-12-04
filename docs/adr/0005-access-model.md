# ADR 0005: Who can see what (access model)

**Status:** Accepted (4 Dec 2026)

## Context

The first `can()` used one broad "manage" action and shared every game with both clubs. Toppa confirmed how access really works, and an architecture review found gaps (takedowns checked too late, download buyers left out, analysis ownership unclear).

## Decision

Access is decided per game, deny by default, in this order: withdrawn games first (Toppa admin and staff only), then Toppa admin, then each action's own rule. Each game lists the clubs that booked it; opposition and leagues get footage only through an explicit share, never codes; players wait for Stage 5; over the storage quota the club's newest games lock in its Hub; paid games are free for up to 5 seat-holding coaches or admins per client club.

The exact rules are not restated here: they live in `public.can()` (ADR 0006) and the policy matrix.

## Consequences

- `packages/auth/test/policy-matrix.json` lists the expected answer for 18 personas × 12 games × 9 actions. CI runs it against the database function itself (ADR 0006).
- Changing a rule means changing the matrix in the same pull request.
