# Salvage list: what comes across from `TOPPA-CB/live`

Nothing is live yet, so this platform is a clean build. Pieces of the earlier build come across only when they already meet the rules in `AGENTS.md`, and are tidied as they move. Update the "Moved" column in the pull request that moves a piece.

**Reviewed:** the old repo's `main` as of 18 Nov 2026 (276 source files, about 46,000 lines: app 8.4k, components 28.8k, lib 8.3k, a hand-written 1,210-line types file, 27 migrations) and **all 15 other branches** (see "Old branches" below).

**How to use this list:** when a stage starts, open the old file for reference, rewrite it into the right package to the rules, add tests, and never import from the old repo.

## Bring across (small, sound, tidy as it moves)

| Old location | What it is | Goes to | Stage | Notes | Moved |
|---|---|---|---|---|---|
| `components/shell/ToppaBrandBadge.tsx`, `ToppaBrandMark.tsx`, `SiteFooter.tsx`, `SocialIconLinks.tsx` | Toppa logo mark, pillar badge, footer | `packages/ui` | Sprint 0 | Replace hard-coded pillar names with Watch/Hub/Staff | |
| `app/globals.css` (143 lines) | Brand tokens | `packages/ui/src/tokens.css` | Sprint 0 | Merge with the new tokens; one set only | |
| `lib/safe-redirect.ts` (62) | Open-redirect guard for sign-in return paths | `packages/auth` | Sprint 0 | Add tests | |
| `lib/format.ts` (61) | Match clock and team abbreviation formatting | `packages/db` | Stage 1 | Add tests | |
| `lib/sports/sportConfigs.ts` (275) | Per-sport periods, scoring, clock rules | `packages/db` (seeds the `codes` table) | Stage 1 | Codes must come from the code list, not constants | |
| `lib/brand/resolve-match-brands.ts`, `sample-crest-colours.ts` (259) | Club colours from crests | `packages/ui` | Stage 1 | Re-key to club IDs | |
| `lib/bunny/signed-hls.ts` + test (408) | Bunny token-signed HLS URLs | `packages/bunny` | Sprint 0 (signed-playback proof) | **Remove the "unsigned" mode and the hard-coded CDN host**; signing is mandatory | |
| `lib/bunny-vod.ts`: `signBunnyTusUpload`, `createBunnyVodVideo` | Browser-to-Bunny TUS upload with a server signature | `packages/bunny` | Stage 2 | Keep the signature pattern; drop the fallback to a session client when the service key is missing | |
| `lib/analysis/rewrite-hls-playlist.ts` + test | HLS playlist rewriting | `packages/bunny` | Stage 5 | Only if still needed with signed URLs | |
| `lib/analysis/sportscode-xml.ts` (165) | Sportscode XML parser | `packages/analysis` | Stage 5 | Fix: keep row colours (Sportscode R,G,B are 16-bit, 0–65535; divide by 257 for 0–255), and re-import **replaces** codes | |
| `components/ScorebugOverlay.tsx` | Client-side scorebug over clean video | `packages/player` | Stage 3 | Already the right pattern (graphics drawn in the browser) | |

## Rework (good ideas, wrong shape: rebuild using the old code as reference)

| Old location | Size | Why rework | Rebuild in | Stage |
|---|---|---|---|---|
| `components/score/*`, `components/toppscore/ToppScoreConsole.tsx` | ~1,500 lines | Scorer UI is useful; writes go straight to `matches`, not an events log; console is 876 lines | `apps/staff` scorer screens + events log | 3 |
| `components/admin/McrConsole.tsx` | 788 | Useful MCR grid; tied to public streams and old tables | `apps/staff` MCR | 3 |
| `components/admin/FixturesWorkspace.tsx`, `BulkFixtureImport.tsx`, `FixturesWeeklySchedule.tsx` | ~2,500 | Free-text teams; no fixture ID or generated label | `apps/staff` Fixture Coder on `gameLabel()` and the code list | 1 |
| `components/admin/MasterDataWorkspace.tsx` | 1,441 | Master data idea is right; becomes the one `codes` table with aliases | `apps/staff` codes | 1 |
| `components/admin/OrganisationSetupManager.tsx`, `OrganisationBrandEditor.tsx` | ~2,200 | Club and team setup with branding preview; too large, mixes LIGR controls | `apps/staff` clubs and teams | 1 |
| `components/admin/VideoUploadPanel.tsx`, `components/analysis/AnalysisUploadModal.tsx` | ~1,200 | Upload flows; rebuild on assets with roles and the fixture ID | `apps/staff` repository | 2 |
| `components/watch/*`, `components/MatchCenterView.tsx`, `StreamingChrome.tsx` | ~2,000 | Watch screens and cinema look; rewire to signed playback and `can()` | `apps/watch` | 4 |
| `components/analysis/AnalysisWorkspace.tsx`, `AnalysisCatalog.tsx`, `AnalysisPlayer.tsx` | ~4,300 | Two files near 2,000 lines; player has the 3-second pre-roll and F = fullscreen | `apps/hub` + `packages/player` to the player rules | 5 |
| `lib/analysis/code-presets.ts` | 73 | Becomes the analysis dictionary in the code list | `codes` (analysis terms) | 5 |
| `app/admin/camera-bookings`, `components/marketing/BookCameraForm.tsx`, `camera_bookings` table | ~700 | Lead capture; not part of the three apps (see open question) | Marketing site | — |

## Leave behind (replaced by the new design)

| Old location | Why | Replaced by |
|---|---|---|
| `supabase/migrations/20261113110000_fix_public_matches_rls_anon.sql` and the other 26 migrations | Public policy leaked video IDs; schema built around free-text teams | New schema in `supabase/migrations`, RLS mirroring `can()` (ADR 0002) |
| `lib/watch-access.ts`, `watch-access-shared.ts`, `lib/entitlements/checkFixtureAccess.ts`, `lib/access.ts`, `lib/viewer-pass.ts` | Several overlapping access checks (~1,400 lines), some in the browser | `can()` in `packages/auth` |
| `lib/bunny-live.ts`, `app/api/bunny/create-stream` | Creates public live streams; never reused or deleted | Stage 3 live in `packages/bunny`, token auth on |
| `app/api/checkout/*`, `app/api/access/unlock`, `app/api/webhooks/stripe`, `lib/stripe.ts` | Unlock without checking payment succeeded; no rate limits | Stage 4 payments in `packages/stripe` |
| `app/api/access-codes/redeem`, `AccessCodesWorkspace.tsx` | Access codes outside the purchase model | Passes in Stage 4 (keep the idea if Toppa wants codes) |
| `lib/tenant-host.ts` (552), `lib/hub-urls.ts`, `proxy.ts` host switching | One app pretending to be several | Three separately deployed apps (ADR 0001) |
| `lib/studioPermissions.ts`, `lib/admin-auth.ts`, `admin_users` | Separate staff permission system | Roles in `packages/auth` |
| `types/match.ts` (1,210 lines, hand-written) | Drifts from the database | Generated Supabase types in `packages/db` |
| `lib/fixture-label.ts` | Free-text label helpers | `gameLabel()` in `packages/db` (done) |
| `app/analysis/*` routes using the old player, `app/api/analysis/hls` | Built on the old access checks | Stage 5 Hub |

## Old branches

Each branch's latest commit was checked against the old `main` history.

| Branch | State | Unique work not on `main` | Verdict |
|---|---|---|---|
| `cursor/analysis-coach-parity` | Merged into `main` | None | Covered by the `main` review; safe to delete |
| `cursor/block3-final-polish-6fc6` | Merged | None | Safe to delete |
| `cursor/block3-finalisation-5f97` | Merged | None | Safe to delete |
| `cursor/block3-streaming-ui-f374` | Merged | None | Safe to delete |
| `cursor/bunny-vod-tus-upload` | Merged | None | Safe to delete (its upload signing is in the bring-across list) |
| `cursor/checkpoint-pre-polish-1b8c` | Merged | None | Safe to delete |
| `cursor/live2-realtime-sql-937b` | Merged | None | Safe to delete |
| `cursor/preflight-audit-harden-878b` | Merged | None | Safe to delete |
| `cursor/seed-demo-match-center-294b` | Merged | None | Safe to delete |
| `cursor/supabase-publishable-key` | Merged | None | Safe to delete |
| `cursor/toolbar-right-contact-4709` | Merged | None | Safe to delete |
| `cursor/wave1-shared-media-contract` | Merged | None | Safe to delete |
| `cursor/wave3-analysis-mvp` | Merged | None | Safe to delete |
| `cursor/local-lead-ux-backup` | **Not merged** | One work-in-progress commit (2 Dec): a redesigned marketing landing page, new Academy and Help pages (`AcademyContent`, `HelpAccordion`, `MarketingShell`), footer and nav changes (about 750 lines) | **Keep** until the marketing-site question is decided; nothing in it belongs in Watch, Hub or Staff |
| `claude/shared-rulebook` | Not merged (old repo PR #4) | Rulebook written for patching the old build | **Obsolete**: replaced by this repo's `AGENTS.md`. Close old PR #4 and delete the branch |

Once the marketing decision is made, every old branch can be deleted; the old `main` stays as the reference copy.

## Open question for Toppa

**Marketing site and Academy.** The old app also holds the commercial landing page, help pages, the camera-booking form and Academy (plus the unmerged redesign on `cursor/local-lead-ux-backup`). The plan's three apps don't include them. Options: keep them in the old `live` repo for now, add a small fourth app (`apps/site`) later, or use a website builder. Until decided, nothing marketing-related comes across.

## Other Toppa repos (reference and parts)

| Repo and file | What it is | Goes to | Stage | Notes |
|---|---|---|---|---|
| `TOPPA-CB/cricket`: `playhq_scraper.py`, `capture_playhq.py` | PlayHQ match reader (ball-by-ball, line-ups) using a headless browser | A server job behind `@toppa/integrations` | 1 (fixtures) and 5 (cricket coding) | Python prototype: port to TypeScript or run as a separate worker; check PlayHQ's terms or ask for API access before relying on scraping |
| `TOPPA-CB/cricket`: `xml_merger.py`, `team_codes.json` | Merges PlayHQ deliveries onto an empty Sportscode timeline; team-name → code map | `packages/analysis`; team codes → the `codes` table | 5 | Team codes become aliases in the one code list |
| `TOPPA-CB/monday_scheduling` | The ops engine: Grounds Directory, venue aliases, Crew Directory and Pay Matrix in Monday, Deputy shift notes | Stays a separate tool | 1–2c | Holds staff personal data in `data/` (gitignored): never copy it here. The platform stores only Monday item IDs and ground codes |
| Fixture reader and team list reader prototypes | Draw and team-list readers | Stage 1 import (dry-run first) | 1 | Location to confirm with Toppa |

