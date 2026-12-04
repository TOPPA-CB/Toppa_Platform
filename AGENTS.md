# Toppa platform — rulebook for Claude, Cursor and developers

Every agent and every developer reads this file before changing code. Claude reads it through `CLAUDE.md`; Cursor reads it directly and through `.cursor/rules/toppa.mdc`.

This is a **Next.js 16** monorepo. APIs differ from older versions: read the guide in `node_modules/next/dist/docs/` before writing Next.js code, and heed deprecation notices.

## 1. What wins when things disagree

1. **`docs/PLATFORM_PLAN.md`** — the agreed plan. This is the target.
2. **This file.**
3. `docs/ARCHITECTURE.md` and the decision records in `docs/adr/`.
4. **The old `TOPPA-CB/live` repo is a parts bin, not a reference.** Only bring code across when it already meets these rules, and tidy it as you bring it (see `docs/SALVAGE.md`). Never copy a pattern from it because "that's how it was done".

If the plan is silent or unclear, stop and ask in the pull request. Don't invent product rules.

## 2. Repo map

| Path | What it is | Deploys to |
|---|---|---|
| `apps/watch` | **Toppa Live**: live streams and replays for parents, fans, public | Its own Vercel project |
| `apps/hub` | **Toppa Analysis Hub**: review, analysis, stats for coaches, analysts, leagues | Its own Vercel project |
| `apps/staff` | **Toppa Portal**: ops, MCR, repository for Toppa staff and operators | Its own Vercel project |
| `apps/site` | **Site**: the public front door at `toppa.com.au` (Home, Book a demo, Help, Privacy, Terms, Toppa Academy shell). Static pages and links only | Its own Vercel project |
| `packages/ui` | Design tokens and shared components (one design system) | — |
| `packages/auth` | Sign-in and the one access check, `can()` | — |
| `packages/db` | Shared keys, game label, generated database types | — |
| `supabase/migrations` | Every database change, in order | Supabase |

New outside services get their own package when their stage starts (e.g. `packages/bunny`, `packages/stripe`, `packages/monday`). Apps never call an outside API directly.

Apps may import packages; packages never import apps; apps never import each other. **`apps/site` may import only `@toppa/ui`**: no database, sign-in, video or payments (lint-enforced, ADR 0004). Toppa Academy stays an empty shell until Toppa decides to build it.

## Product names

Anything people see (page titles, headings, menus, emails, help text) uses the product names. Code and docs may use the short names.

| Product name (user-facing) | Short name in code and docs | Folder |
|---|---|---|
| **Toppa Live** | Watch | `apps/watch` |
| **Toppa Analysis Hub** | Hub | `apps/hub` |
| **Toppa Portal** | Staff | `apps/staff` |
| **Toppa Academy** (shell) | Academy | `apps/site/app/academy` |
| **Toppa Score** | Score | scorer screens in `apps/staff` (Stage 3) |

Toppa Portal is for Toppa staff only. It is never linked from the public site, is marked noindex, and once sign-in lands (Sprint 0) every Portal page requires a Toppa role (`toppa_admin`, `toppa_staff`, `toppa_analyst` or `operator`).

## 3. Engineering rules (non-negotiable)

A pull request that breaks one of these is not merged.

1. **One codebase, separately deployed apps.** Shared code (UI, player, auth, database, one package per outside service) is written once. No second video player, no second sign-in, no second design system. An error in one app must never take down another.
2. **Access is decided in the database, once.** Row-level security mirrors `packages/auth` `can()`. Pages never receive data the viewer isn't allowed to have; hiding things in the browser is not access control. Deny by default.
3. **Video only plays through a short-lived signed link** issued by the server after `can()` says yes. No public Bunny libraries or streams; no raw Bunny IDs in pages or public API responses. Live streams use Bunny token auth refreshed silently by the player, so a 90-minute game never cuts out. Each account can watch on 2 screens at once.
4. **Every external write is idempotent and logged.** Calls to Bunny, Stripe, Monday, Deputy and LIGR carry a key (fixture ID + action); running twice changes nothing. Payments unlock only on a verified, successful payment. Every change is written to the one events log.
5. **One master per data type.** Other systems hold only its ID (section 4).
6. **Dry run first.** Every import, sync and data migration has a dry-run mode and a preview; production data changes need a human yes.
7. **Small, typed, tested at the seams.** TypeScript strict (no `any`, no `@ts-ignore` without a reason). A recorded-response test for each integration. Files stay under about 400 lines (lint warns; CI fails on warnings).

**Video bytes never pass through Vercel.** Uploads go straight from the browser to Bunny; long jobs (joining split camera files) run in a worker on Bunny Magic Containers.

**Server secrets stay on the server.** Lint blocks reading `SUPABASE_SERVICE_ROLE_KEY`, Bunny keys or Stripe secrets outside `packages/*/src/server` and `apps/*/app/api`. The browser only sees `NEXT_PUBLIC_` variables.

## 4. Data spine

| Concern | Rule | Master |
|---|---|---|
| Fixtures | One `fixtures` table. Fixture ID is the key everything else carries. | Platform |
| Game label | `YYMMDD_Sport_Comp_Round_HOMEvAWAY_Grade`, generated by `gameLabel()` in `packages/db`, never typed. Asset files add `[_Role][_Part]` via `assetLabel()`. | Platform |
| Codes | One `codes` table with aliases: schools, sports, competitions, rounds, grades, analysis terms. | Platform |
| Clubs, teams | Branding, package, hours, revenue share % | Platform |
| Players | One player ID for life; first and last name only, plus school and team. No birth dates, photos or contact details. | Platform |
| Jobs, crew, grounds, venue aliases | Monday, via the separate ops engine. Store only the Monday item ID and ground code. | Monday |
| Shifts, staff | Deputy. Read-only. | Deputy |
| Video files | `assets`: role (programme, clean, camera original, extra angle, ref audio), match-clock offset, duration. Bytes in Bunny. | Platform |
| Events | One log of scoring events, code imports, shares, purchases and alerts, each tied to a fixture ID | Platform |

Use the branded ID types in `packages/db/src/ids.ts`. Never store team or venue names as free text where an ID exists.

## 5. Product rules agents must not break

- **Visibility is set once per game:** public, paid, club, private. Every app obeys the same setting via `can()`.
- **Player names never appear on public or paid Toppa Live pages.** Names appear only in the Toppa Analysis Hub to signed-in club members. A player's opt-out hides their name and stats everywhere without removing the game.
- **Graphics:** Toppa's own (direct) streams stay clean, with scorebugs and sponsor graphics drawn as a client-side overlay. LIGR programme feeds arrive with graphics burnt in; that's expected. Store the clean feed alongside where one exists.
- **Paid ad-free** removes Toppa-inserted ads and page banners only.
- **Storage hours:** every coach-visible camera angle counts; raw `_Part` files and duplicate clean/programme feeds don't count twice. Over the limit: 7-day grace with an upgrade banner, then the oldest unpinned games hide.
- **Analysis:** Sportscode XML or any XML of the same shape. Clicking a code plays from its exact start with no jump-back. Re-importing an XML for the same game replaces its codes, never appends. Keep Sportscode row colours.
- **Retired:** the old Laravel coaching app. Don't integrate with it.
- User-facing copy is plain Australian English (organisation, analyse, colour, centre), using the product names above.

## 6. How Claude and Cursor work together

- **Who does what by default:** Claude takes foundations, access, payments, the database and integrations, plus reviews. Cursor takes screens, layouts, styling and quick changes. Either can do either; the rule is **never both on the same files at once**.
- **Tickets:** every task is a GitHub issue with a "done when" check. Label it `claude` or `cursor` when you start, so work is claimed.
- **Branches:** `claude/<stage>-<task>` and `cursor/<stage>-<task>`. Nobody pushes to `main`.
- **Open a draft pull request early** so the other side can see what you're on. Don't commit to the other tool's branch; review and comment instead.
- **Small and often:** one task per pull request; rebase on `main` before asking for review; delete the branch after merge.
- **Every pull request** uses the template: stage, what changed, rules touched, how it was tested, anything found that conflicts with the plan.
- **Before asking for review run `npm run check`** (format, lint, types, tests, build). CI runs the same and must pass before merge.
- **When something new is decided, update this file or the plan in the same pull request**, so both tools learn it at once.

## 7. Safety

- Never commit `.env*` files (only `.env.example`), keys or tokens.
- Agents never write to production databases or production Bunny/Stripe. Use staging and test mode.
- During the season, database migrations only add; they never rename or drop. Every change is a file in `supabase/migrations/`.
- No staff or player personal data in the repo, logs, test fixtures or screenshots.
