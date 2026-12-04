# Toppa Platform Plan v2 — engineering summary

Source: "Toppa Platform Plan v2" (4 Dec 2026), agreed with Toppa and reviewed by the development team. This file is the engineering summary agents build from. Where it disagrees with code or older docs, **this file wins** (see `AGENTS.md` section 1). Change it only through a reviewed pull request approved by Toppa.

Nothing is live yet. This repo is a clean build of the whole platform, launched in stages (internally first). The earlier build, `TOPPA-CB/live` (data in the Supabase project TOPPA - Live2), is the reference for features and how screens look; its code is a parts bin: pieces that already meet these rules are brought across, the rest is left behind (see `docs/SALVAGE.md`).

## What Toppa is building

Toppa films school and club sport with a trained operator who also scores the game, and turns each game into three things: a stream people pay to watch (**Toppa Live**), a library coaches analyse (**Toppa Analysis Hub**), and data that follows each player (stats). Staff run it all from **Toppa Portal** (ops, MCR, repository). The public front door is a simple site at `toppa.com.au`, with **Toppa Academy** as an empty shell for later.

## Shape

- One codebase, four separately deployed apps: **Toppa Live** (`apps/watch`), **Toppa Analysis Hub** (`apps/hub`), **Toppa Portal** (`apps/staff`, staff only) and the **Site** (`apps/site`, static). Shared packages for UI, player, auth, database and integrations (one server-only entry per outside service). One customer sign-in across Toppa Live and the Hub; the Portal has its own staff sign-in with a second factor.
- Stack: Next.js on Vercel, TypeScript strict, Supabase (Postgres, Auth, RLS), Bunny Stream and Storage (Sydney), Stripe, LIGR (graphics and multi-camera production), LiveU (capture), Monday and Deputy (ops, via the separate `toppa-ops-engine`).
- AWS Glacier Deep Archive holds old Google Drive footage only, moved by a one-off ops job. It is not part of the platform.

## Engineering rules

They live in `AGENTS.md` section 3 and aren't repeated here. Who can do what lives in the access migration (`supabase/migrations/20261204000100_access.sql`).

## Build stages

| Stage | First users | Ships | Done when |
|---|---|---|---|
| **Sprint 0. Foundations** | Dev team | This repo, checks and guardrails, staging, four app shells, sign-in (Portal with MFA), roles, the shared access check and its policy matrix, events log, signed-playback proof | All apps run on staging; one customer sign-in works across Toppa Live and the Hub; each role sees only what it should, proven by the policy matrix run against the database rules; a signed test video plays |
| **1. Fixtures and codes** | Toppa staff (first internal launch) | Fixture Coder in the Portal; one code list with aliases; fixture ID and generated game label; client clubs per game; team sheets; per-player opt-out; push fixture ID to Monday Uploads rows; fixture status (scheduled, live, ended, cancelled, postponed, forfeited) so washouts and forfeits never trigger missing-upload alerts; draw import from CSV or a spreadsheet that updates in place (Thursday time or ground changes never duplicate a fixture), with a dry-run preview of the changes; quick-add for a scratch match; Portal screens usable on a phone at the ground (48 px tap targets, readable outdoors) ready for Stage 3; **Book a demo** requests from the Site go straight into Monday as leads (through a small server endpoint outside `apps/site`, with spam protection) | A week's draw imports with zero typed labels; Monday rows carry the fixture ID; re-importing changes nothing |
| **2. Repository** | Toppa staff | Browser-to-Bunny uploads by fixture ID (raw parts to `raw/{fixture_id}/`); split-file joiner on Bunny Magic Containers; versions on one match clock; hours meter; staff search; 10pm missing-upload alert that updates Monday | A full weekend lands in the repository, not Drive; every file labelled; the alert fires for a missing game |
| **3. Capture and live** | Staff and operators | Direct and LIGR modes; streams open at kick-off and close on "end"; recording lands in the repository; YouTube and client destinations; operator scoring events; **game-day controls**: MCR score lock (stops scorer edits), on-stream banner message, hide scorebug, scorebug text colour picked automatically from the club's colours; stream-drop alert | A LIGR game and a direct game both stream, record and appear with their scoring events |
| **4. Toppa Live** | Parents and public (first external launch) | Public/paid/club/private visibility; per game, tournament, season, finals pass, paid download; client branding on Toppa subdomains; sponsor slots and paid ad-free; ledger and monthly revenue-share statement on net receipts; Stripe idempotent checkout and deduplicated webhooks; **access codes** (free or discounted, use limits, expiry, batches, optional download); **free access by school or club email domain**; **replay windows** (replays expire when set) and free highlight windows that then become a short preview; **checkout without an account** (pay with email, get a pass link; can claim it into an account later); Toppa Live home with trending, pinned and "show on home" games and view counts; club pages with social links; rate limits | A parent buys a pass and watches a full game without being cut off; a non-buyer can't, however they try |
| **5. Toppa Analysis Hub** | 2–3 pilot schools' coaches | Exact-start playback, row mode, F/B keys, Sportscode colours, replace on re-import; analysis dictionary and aliases; **playlists** (club, team or private; share link to players; soft delete); **telestrator** (draw on clips, saved with the clip); **team chat** for coaches, analysts and club admins, per team and per game; **continue watching** (resume where you left off); opposition and league sharing; coach downloads within limits; club archive with hours meter; players | An analyst drops an XML and the coach reviews it the same night; a shared game reaches the opposition without their codes |
| **6. Stats** | Pilot coaches, then everyone | Game and season dashboards, rugby first; every number plays its clips; players named from team sheets | Clicking any number plays exactly those clips, by named player |

**Sprint 0 order**, one pull request each: (1) staging Supabase and migrations from CI; (2) four Vercel projects with a preview link on every pull request; (3) customer sign-in and Portal sign-in with MFA, plus the `proxy.ts` nonce CSP; (4) roles, a "demo weekend" of sample data with a staging persona switcher, and the append-only events table; (5) signed-playback proof with Bunny and the playback session store, checked on desktop and on iPhone Safari and AirPlay.

Game-day practice: staging before production; no deploys to Toppa Live or Toppa Portal from Friday 6pm to Sunday 10pm in season; one-click rollback; error tracking and SMS alerts; tested backups; a named developer on call on Saturdays.

## Decisions (don't reopen without Toppa)

- **Naming:** game label `YYMMDD_Sport_Comp_Round_HOMEvAWAY_Grade`, generated per fixture from its local date; asset files add `[_Role][_Part]`. Grade = client team's grade (home team's when both or neither are clients); the other side's added only when different. Rounds `R01`, trials `T01`, finals `QF/SF/PF/GF/F1`, duplicates `_D2`/`_G2`. Labels are for screens and download names; files are stored by fixture and asset ID. Implemented in `packages/db/src/game-label.ts`.
- **Codes:** one list with aliases and a learning loop. Admins approve school, round and grade codes; Toppa analysts approve analysis terms.
- **Players:** one ID for life; names in Title Case; numbers belong to each game's team sheet; no cap on players; names never on public or paid Toppa Live pages; opt-out hides the player, never the game.
- **Consent:** assumed; the school confirms once; players can opt out; staff can take footage down.
- **Ops:** Monday and Deputy run operations; Monday is master for grounds and venue aliases; one Deputy account after 8 Dec 2026; chain fixture → job → crew → kit.
- **Capture:** modes per competition: LIGR, Direct, Upload. Every LIGR game also records to Toppa. Clean feed via LiveU cloud split, card upload as fallback. Operators score every event. Ref mic as a second audio track. Multi-camera for certain clients.
- **Repository:** staff-only; footage stored once with grants; originals download for staff only. Split camera parts are stitched into one file per angle **without re-encoding** (no quality loss). That master lives in Bunny Storage and is what coaches download; Bunny Stream keeps only the 360p, 720p and 1080p viewing versions ("Keep Original Files" off, MP4 Fallback off, one storage region). Raw parts are deleted only after the master passes its checks and a verification period (length: see Open). From **Stage 2b**, once real weekends are flowing, a background job **compresses each master** to efficient high-quality H.264 (one keyframe per second, so clips start exactly and open in Sportscode) and swaps it in after the same checks.
- **Storage:** 30/100/200-hour tiers per team; every coach-visible angle counts; raw parts and duplicate feeds don't count twice; 7-day grace over the limit, then the club's **newest** unpinned games lock in its Hub, like Hudl: a greyed-out thumbnail with a padlock and "Storage limit exceeded", no playback, until the club deletes footage or upgrades. Toppa Live buyers keep access.
- **Toppa Live:** visibility set once per game; passes per game, tournament, season and finals; paid downloads; sponsor slots with paid ad-free; each client club gets up to 5 free seats for its coaches and admins on paid games, handed out by the club's Super Admin (players and parents buy); client shares on net receipts (after GST, Stripe fees, refunds), paid by monthly statement; client sites on Toppa subdomains first.
- **Toppa Analysis Hub:** separate app from Toppa Live; Sportscode or same-shape XML; each game lists the clubs that booked it (one or both teams), and only those clubs see it unless it is shared; a league share reaches every signed-in coach and club admin in that league; footage shared, analysis private to the club that owns it; coaches download the joined file within limits; coaches and admins first, then players.
- **Analysis Hub collaboration:** playlists, telestrator drawings and team chat are core Hub features (restored from the earlier build). Each belongs to one club and is never shown to an opposition or league it is shared with. Chat is kept, not deleted by users; the club's Super Admin and Toppa staff can remove a message, which leaves a note in the events log. Players join chat only after the privacy decision in Open.
- **Toppa Portal:** staff only; never linked from the Site; noindex; separate sign-in cookie; second factor for admin and staff.
- **Accounts and billing:** each club or school has one **Super Admin** (a club admin) who runs the club account: members, the 5 free Toppa Live seats, sharing and storage. Packages per team per year with multi-team discounts; sign-in by email link, Google or password.
- **Alerts:** stream dropped and upload missing go by SMS and to Monday; everything else by email.
- **Brand:** from the Toppa brand book and supplied logo files. Font Geologica (self-hosted). Colours as drawn in the logo: azure `#0899F7`, red `#FB2434`, Carbon Black `#1E2124`. The book's listed Confidence Blue `#0052CC` is used for links and buttons on light backgrounds, where azure is too faint to read. Red marks live; it is never the main button colour. Logo files and their rules: `packages/ui/assets/` (traced from PNGs until the designer's vector originals arrive). Tokens and their readability test: `packages/ui/src/tokens.css`, `tokens.test.ts`.
- **Light and dark mode:** every app and the Site offer Light, Dark and Match my device (default). The choice is remembered across all Toppa apps and applied before the page appears, so it never flashes the other theme.

## Open (ask Toppa before building)

- Verification period before raw camera parts are deleted (suggest 14 days after the joined file passes its checks, instead of keeping them all season).
- Top streaming quality: 1080p (suggested) or 4K for some clients.
- Compressed master quality: pick by eye from 3 real games encoded at 2–3 levels, with file sizes and monthly cost side by side (Stage 2b).
- Web addresses for the apps (e.g. `live.`/`analysis.`/`portal.toppa.com.au`).
- How pass revenue splits between clubs (before Stage 4).
- Per-competition packages.
- Download limits and add-on price; sponsor slot format; ad-free price.
- LIGR and LiveU API access.
- Children's Online Privacy Code obligations for player names and clips (before Stage 1 ships).
- Players in Hub team chat: whether under-18 players can join, and the safeguarding rules if they do (only in team channels with two or more adults, no private one-to-one messages, Super Admin can see all). Before players are added to the Hub.
- Access-code and email-domain rules: which clubs may hand out free codes, and whether school-domain access covers replays and downloads (before Stage 4).
