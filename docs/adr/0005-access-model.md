# ADR 0005: Who can see what (access model)

**Status:** Accepted (4 Dec 2026)

## Context

The first `can()` used one broad "manage" action and shared every game with both clubs. Toppa confirmed how access really works, and an architecture review found gaps (takedowns checked too late, download buyers left out, analysis ownership unclear).

## Decision

`can(person, action, game)` in `packages/auth` decides everything, deny by default, in this order:

1. **Withdrawn** games (takedowns) are visible only to Toppa admin and staff, whatever the visibility.
2. Toppa admin can do everything.
3. The action's own rule:

| Action | Who |
|---|---|
| `watch` | public: everyone. paid: buyers of the game or its download, plus up to 5 coaches or club admins per client club who hold a free Toppa Live seat (players and parents buy). club: members of a client club. private: coaches and club admins of a client club. Toppa staff and analysts always. |
| `review` (Hub) | Coaches and club admins of a **client club** (each game lists its clients; sometimes only one team books), of a club the game is shared with, or of any club in a league it is shared with; league admins of that league; Toppa staff and analysts. Players wait for Stage 5. |
| `read_analysis` / `write_analysis` | The club that owns the analysis (`analysisOwnerClubId`) plus Toppa analysts (write) and staff (read). Opposition and league viewers get footage, never codes. |
| `download` | Toppa roles; download buyers; client-club coaches and admins within their download limit. |
| `download_original`, `manage_fixture` | Toppa staff. |
| `upload_asset`, `score_live` | Toppa staff, or the operator assigned to the fixture while the upload or live window is open. |

**Over the storage quota:** after the 7-day grace, the club's **newest** unpinned games hide from that club in the Hub (not the oldest), which pushes clubs to delete old footage. Buyers on Toppa Live keep their access.

## Consequences

- `packages/auth/test/policy-matrix.json` lists the expected answer for 18 personas × 12 games × 9 actions. Vitest runs it against `can()`; the same file will be run against Postgres row-level security in Sprint 0, so both agree.
- Changing a rule means changing the matrix in the same pull request.
