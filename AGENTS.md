# Toppa platform — rulebook for Claude, Cursor and developers

Every agent and every developer reads this file before changing code. Claude reads it through `CLAUDE.md`; Cursor reads it directly and through `.cursor/rules/toppa.mdc`.

This is a **Next.js 16** monorepo. APIs differ from older versions: read the guide in `node_modules/next/dist/docs/` before writing Next.js code, and heed deprecation notices.

## 1. Where each thing lives (one home per fact)

Every rule or decision is written in exactly **one** place. Everywhere else links to it. If you change a decision, change it in its home and nowhere else; if you find the same rule written twice, delete the copy and link to the home.

| What | Its one home |
|---|---|
| What we're building, stages, product decisions, open questions | `docs/PLATFORM_PLAN.md` |
| Who can do what to which game | `public.can()` in `supabase/migrations/20261204000100_access.sql`, proven by `packages/auth/test/policy-matrix.json` |
| Engineering rules, data spine, product names, how Claude and Cursor work | This file |
| How the pieces connect (video flow, sign-in, payments flow, environments) | `docs/ARCHITECTURE.md` |
| Why a past decision was made | `docs/adr/` (history: never edited to change a rule) |
| Code to bring across from the old repo | `docs/SALVAGE.md` |

**What wins when things disagree:** the plan, then the access migration, then this file, then `ARCHITECTURE.md`. The old `TOPPA-CB/live` repo and its Supabase project (TOPPA - Live2) are **a reference for what the product does and how its screens look**, and **a parts bin for code**: features and screens found there belong in the plan (if one is missing, add it to the plan in a pull request rather than building it quietly); code comes across only when it already meets these rules (see `docs/SALVAGE.md`); never copy a code pattern from it because "that's how it was done". If the plan is silent or unclear, stop and ask in the pull request. Don't invent product rules.

## 2. Repo map

Four separately deployed apps and shared packages.

| Path | What it is | Deploys to |
|---|---|---|
| `apps/watch` | **Toppa Live**: live streams and replays for parents, fans, public | Its own Vercel project |
| `apps/hub` | **Toppa Analysis Hub**: review, analysis, stats for coaches, analysts, leagues | Its own Vercel project |
| `apps/staff` | **Toppa Portal**: ops, MCR, repository for Toppa staff and operators | Its own Vercel project |
| `apps/site` | **Site**: the public front door at `toppa.com.au` (Home, Book a demo, Help, Privacy, Terms, Toppa Academy shell). Static pages and links only | Its own Vercel project |
| `packages/ui` | Design tokens and shared components (one design system) | — |
| `packages/player` | The one video player (signed links, token refresh, overlays). Created in Stage 2 | — |
| `packages/auth` | Sign-in, `can()` (asks the database), playback sessions, the policy matrix | — |
| `packages/db` | Shared keys, game label, generated database types | — |
| `packages/integrations` | Every outside service, one server-only subpath each: `/bunny`, `/stripe`, `/monday`, `/ligr`, `/deputy`, `/email` (Resend), `/ai` (fixture and team-sheet reading) | — |
| `supabase/migrations` | Every database change, in order, including the access rules | Supabase |

Apps never call an outside API directly; they import the one subpath they need from `@toppa/integrations`. Every file there starts with `import "server-only"`.

Apps may import packages; packages never import apps; apps never import each other. **`apps/site` may import only `@toppa/ui`**: no database, sign-in, video or payments (lint-enforced). Toppa Academy stays an empty shell until Toppa decides to build it.

## Product names

Anything people see (page titles, headings, menus, emails, help text) uses the product names, in plain Australian English (organisation, analyse, colour, centre). Code and docs may use the short names.

| Product name (user-facing) | Short name in code and docs | Folder |
|---|---|---|
| **Toppa Live** | Watch | `apps/watch` |
| **Toppa Analysis Hub** | Hub | `apps/hub` |
| **Toppa Portal** | Staff | `apps/staff` |
| **Toppa Academy** (shell) | Academy | `apps/site/app/academy` |
| **Toppa Score** | Score | scorer screens in `apps/staff` (Stage 3) |

## 3. Engineering rules (non-negotiable)

A pull request that breaks one of these is not merged.

1. **One codebase, separately deployed apps.** Shared code (UI, player, auth, database, integrations) is written once. No second video player, no second sign-in, no second design system. An error in one app must never take down another.
2. **Access rules are written once, in the database.** `public.can()` is the only implementation (row-level security and `hub_games()` use set-based versions of it for speed, and a test proves they match it for every persona and game). Server code asks it through `can()` from `@toppa/auth/server`; row-level security uses it too. Never re-implement a rule in TypeScript, not even "just for the UI". Changing a rule means changing the migration and the policy matrix in the same pull request. Deny by default; pages never receive data the viewer isn't allowed to have.
3. **Video only plays through a short-lived signed link**, issued after `can("watch")` says yes. No public Bunny libraries; no raw Bunny IDs in pages or public responses. The access check happens once, when play is pressed; after that a signed playback session keeps the stream alive without touching the database (`ARCHITECTURE.md`, "Video").
4. **Every external write is idempotent; records are never edited.** Every call to an outside service carries a key, so running it twice changes nothing (keys and webhook handling: `ARCHITECTURE.md`). `events` and `ledger_entries` are append-only; corrections are new rows. Payments unlock only on a verified, successful payment.
5. **One master per data type.** Other systems hold only its ID (section 4).
6. **Dry run first.** Every import, sync and data migration has a dry-run mode and a preview; production data changes need a human yes.
7. **Small, typed, tested at the seams.** TypeScript strict (no `any`, no `@ts-ignore` without a reason). A recorded-response test for each integration. Files over 350 lines get a warning (`npm run check:size`); lint fails any file over 500. Exempt: `*.generated.ts`, `database.types.ts`, `*.test.ts`, `supabase/migrations/**`.

**Dates are strings.** Servers run in UTC, where a Saturday-morning Sydney game is still Friday. Game dates are ISO `"YYYY-MM-DD"` strings in the **venue's local time zone** (each venue and fixture carries an IANA zone such as `Australia/Sydney` or `Pacific/Auckland`); convert with a zone-aware helper, never the server clock; lint bans `getDate`, `getDay`, `getMonth`, `getFullYear` and `getHours` outside tests.

**Video bytes never pass through Vercel.** Browser → Bunny uploads; joining runs on Bunny Magic Containers.

**Server secrets stay on the server.** Lint blocks reading `SUPABASE_SERVICE_ROLE_KEY`, Bunny keys, Stripe secrets or `PLAYBACK_SESSION_SECRET` outside `packages/*/src/server`, `packages/integrations` and `apps/*/app/api`. The browser only sees `NEXT_PUBLIC_` variables.

**Things agents get wrong:** player names never appear on public or paid Toppa Live pages; Toppa Portal is never linked from the Site; the old Laravel coaching app is retired (don't integrate with it).

## 4. Data spine

| Concern | Rule | Master |
|---|---|---|
| Fixtures | One `fixtures` table. Fixture ID is the key everything else carries. `fixture_clients` lists the clubs that booked the game (one or both teams). | Platform |
| Game label | Generated by `gameLabel()` in `packages/db` from an ISO date string, never typed; `assetLabel()` adds `[_Role][_Part]`. For screens and download names only, never storage keys. Format: the plan, "Naming". | Platform |
| Codes | One `codes` table with aliases: schools, sports, competitions, rounds, grades, analysis terms. | Platform |
| Clubs, teams | Branding, country and currency (AUD or NZD), package, hours, download limit, revenue share %. Each club has one Super Admin, who manages members, seats, sharing and storage (`can_manage_club()`). | Platform |
| People and roles | `memberships`: one row per role; free Toppa Live seats and the Super Admin flag live here. | Platform |
| Players | One player ID for life; first and last name only, plus school and team. No birth dates, photos or contact details. | Platform |
| Contractor tasks | `tasks` inside an event (fixture): type (filming or analysis), assignment, status history, ratings, availability. Written to Monday (and on to Deputy) with the Monday item ID kept; no pay data. | Platform |
| Crew records, grounds, venue aliases | Monday, via the separate ops engine (`TOPPA-CB/monday_scheduling`). Store only the Monday item ID and ground code. | Monday |
| Shifts, staff | Deputy. Read-only. | Deputy |
| Video files | `assets`: role (programme, clean, camera original, extra angle, ref audio), match-clock offset, duration. Bytes in Bunny, keyed by fixture and asset ID. | Platform |
| Analysis | `analysis_clips`: one row per Sportscode code, owned by one club; replaced as a set on re-import. A clip made public carries who approved it and when; approval is refused while an opted-out player is flagged in that game. | Platform |
| Hub collaboration | `playlists` and `playlist_items` (clip in/out on the match clock), `clip_drawings` (telestrator, JSON per clip), `chat_messages` (per club team, optionally per game; removal hides the message and is a new event, never an edit; hidden messages are kept privately for 12 months), `watch_progress`. Each row belongs to one club; never visible through a share. | Platform |
| Shares | `fixture_shares`: which clubs or leagues may review a game (footage only, never codes). | Platform |
| Access | `entitlements`: who bought which game (passes expand to games; a paid download writes a `watch` and a `download` row). | Platform |
| Access codes | `access_codes` (kind, discount, use limit, expiry, batch, grants download) and `code_redemptions`; a redemption writes `entitlements` rows. | Platform |
| Credits | `credit_entries`: append-only per club (pack bought, game used, washout returned); balance = sum. Visible to the club's Super Admin and Toppa staff only. | Platform |
| Money | `ledger_entries`: append-only, integer cents (payments, GST, fees, refunds, revenue share). | Platform (Stripe processes) |
| Events | Append-only log of scoring events, imports, shares, takedowns and alerts, each tied to a fixture ID. | Platform |

Use the branded ID types in `packages/db/src/ids.ts`. Never store team or venue names as free text where an ID exists.

## 5. How Claude and Cursor work together

- **Who does what by default:** Claude takes foundations, access, payments, the database and integrations, plus reviews. Cursor takes screens, layouts, styling and quick changes. Either can do either; the rule is **never both on the same files at once**.
- **Tickets:** every task is a GitHub issue with a "done when" check. Label it `claude` or `cursor` when you start, so work is claimed.
- **Branches:** `claude/<stage>-<task>` and `cursor/<stage>-<task>`. Nobody pushes to `main`; `main` only changes through a pull request with green checks.
- **Open a draft pull request early** so the other side can see what you're on. Don't commit to the other tool's branch; review and comment instead.
- **Small and often:** one task per pull request; rebase on `main` before asking for review; delete the branch after merge.
- **Every pull request** uses the template: stage, what changed, rules touched, how it was tested, anything found that conflicts with the plan.
- **Before asking for review run `npm run check`** (format, lint, file sizes, types, tests including the access rules against Postgres, build). CI runs the same.
- **When something new is decided, change its one home (section 1) in the same pull request**, so both tools learn it at once.

## 6. Safety

- Never commit `.env*` files (only `.env.example`), keys or tokens.
- Agents never write to production databases or production Bunny/Stripe. Use staging and test mode.
- During the season, database migrations only add; they never rename or drop. Every change is a file in `supabase/migrations/`.
- **Once a migration has been applied to staging, never edit it**: add a new migration. (Supabase records which files ran; an edited file would never run again.)
- **Every new database function grants its own `EXECUTE`.** The access migration revokes Supabase's default grants, so a new function is callable by nobody until it says who. Anything in `public` is callable over the Supabase API: internal helpers go in `app_hidden`.
- No staff or player personal data in the repo, logs, test fixtures or screenshots.
