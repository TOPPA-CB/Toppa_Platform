# Toppa Platform Plan v2 — engineering summary

Source: "Toppa Platform Plan v2" (4 Dec 2026), agreed with Toppa and reviewed by the development team. This file is the engineering summary agents build from. Where it disagrees with code or older docs, **this file wins** (see `AGENTS.md` section 1). Change it only through a reviewed pull request approved by Toppa.

Nothing is live yet. This repo is a clean build of the whole platform, launched in stages (internally first). The earlier build, `TOPPA-CB/live`, is a parts bin: pieces that already meet these rules are brought across; the rest is left behind (see `docs/SALVAGE.md`).

## What Toppa is building

Toppa films school and club sport with a trained operator who also scores the game, and turns each game into three things: a stream people pay to watch (Watch), a library coaches analyse (Hub), and data that follows each player (stats). Staff run it all from Staff (ops, MCR, repository).

## Shape

- One codebase, three separately deployed apps: **Watch**, **Hub**, **Staff**. Shared packages for UI, player, auth, database and each outside service. One sign-in across all three.
- Stack: Next.js on Vercel, TypeScript strict, Supabase (Postgres, Auth, RLS), Bunny Stream and Storage (Sydney), Stripe, LIGR (graphics and multi-camera production), LiveU (capture), Monday and Deputy (ops, via the separate `toppa-ops-engine`).
- AWS Glacier Deep Archive holds old Google Drive footage only, moved by a one-off ops job. It is not part of the platform.

## Engineering rules

See `AGENTS.md` section 3. In short: one codebase / three apps; access decided in the database once; video only through short-lived signed links; every external write idempotent and logged; one master per data type; dry run first; small, typed, tested at the seams. No video bytes through Vercel.

## Build stages

| Stage | First users | Ships | Done when |
|---|---|---|---|
| **Sprint 0. Foundations** | Dev team | This repo, checks and guardrails, staging, three app shells, one sign-in, roles, the shared access check, events log, signed-playback proof | All three apps run on staging; one sign-in works across them; each role sees only what it should, proven by tests; a signed test video plays |
| **1. Fixtures and codes** | Toppa staff (first internal launch) | Fixture Coder in Staff; one code list with aliases; fixture ID and generated game label; team sheets; per-player opt-out; push fixture ID to Monday Uploads rows | A week's draw imports with zero typed labels; Monday rows carry the fixture ID; re-importing changes nothing |
| **2. Repository** | Toppa staff | Browser-to-Bunny uploads by fixture ID; split-file joiner on Bunny Magic Containers; versions on one match clock; hours meter; staff search; 10pm missing-upload alert that updates Monday | A full weekend lands in the repository, not Drive; every file labelled; the alert fires for a missing game |
| **3. Capture and live** | Staff and operators | Direct and LIGR modes; streams open at kick-off and close on "end"; recording lands in the repository; YouTube and client destinations; operator scoring events; stream-drop alert | A LIGR game and a direct game both stream, record and appear with their scoring events |
| **4. Watch** | Parents and public (first external launch) | Public/paid/club/private visibility; per game, tournament, season, finals pass, paid download; client branding on Toppa subdomains; sponsor slots and paid ad-free; monthly revenue-share statement on net receipts; Stripe payment checks and rate limits | A parent buys a pass and watches a full game without being cut off; a non-buyer can't, however they try |
| **5. Hub (analysis)** | 2–3 pilot schools' coaches | Exact-start playback, row mode, F/B keys, Sportscode colours, replace on re-import; analysis dictionary and aliases; playlists; opposition and league sharing; coach downloads within limits; club archive with hours meter | An analyst drops an XML and the coach reviews it the same night; a shared game reaches the opposition without their codes |
| **6. Stats** | Pilot coaches, then everyone | Game and season dashboards, rugby first; every number plays its clips; players named from team sheets | Clicking any number plays exactly those clips, by named player |

Game-day practice: staging before production; no deploys to Watch or Staff from Friday 6pm to Sunday 10pm in season; one-click rollback; error tracking and SMS alerts; tested backups; a named developer on call on Saturdays.

## Decisions (don't reopen without Toppa)

- **Naming:** game label `YYMMDD_Sport_Comp_Round_HOMEvAWAY_Grade`, generated per fixture; asset files add `[_Role][_Part]`. Grade = client team's grade; the other side's added only when different. Rounds `R01`, trials `T01`, finals `QF/SF/PF/GF/F1`, duplicates `_D2`/`_G2`. Implemented in `packages/db/src/game-label.ts`.
- **Codes:** one list with aliases and a learning loop. Admins approve school, round and grade codes; Toppa analysts approve analysis terms.
- **Players:** one ID for life; names in Title Case; numbers belong to each game's team sheet; no cap on players; names never on public or paid Watch pages; opt-out hides the player, never the game.
- **Consent:** assumed; the school confirms once; players can opt out; staff can take footage down.
- **Ops:** Monday and Deputy run operations; Monday is master for grounds and venue aliases; one Deputy account after 8 Dec 2026; chain fixture → job → crew → kit.
- **Capture:** modes per competition: LIGR, Direct, Upload. Every LIGR game also records to Toppa. Clean feed via LiveU cloud split, card upload as fallback. Operators score every event. Ref mic as a second audio track. Multi-camera for certain clients.
- **Repository:** staff-only; footage stored once with grants; originals download for staff only; raw parts kept one season.
- **Storage:** 30/100/200-hour tiers per team; every coach-visible angle counts; raw parts and duplicate feeds don't count twice; 7-day grace over the limit, then the oldest unpinned games hide.
- **Watch:** visibility set once per game; passes per game, tournament, season and finals; paid downloads; sponsor slots with paid ad-free; client shares on net receipts (after GST, Stripe fees, refunds), paid by monthly statement; client sites on Toppa subdomains first.
- **Hub:** separate app from Watch; Sportscode or same-shape XML; leagues see only games clubs share; footage shared with the opposition, analysis private; coaches download the joined file within limits; coaches and admins first, then players.
- **Accounts and billing:** packages per team per year with multi-team discounts; sign-in by email link, Google or password.
- **Alerts:** stream dropped and upload missing go by SMS and to Monday; everything else by email.

## Open (ask Toppa before building)

- Web addresses for the three apps (`live.`/`analysis.`/`studio.` or `watch.`/`hub.`/`staff.toppa.com.au`).
- Do the two clubs' own members (players, parents) watch paid games free, or buy a pass? (`can()` currently lets only their coaches and admins in free.)
- How pass revenue splits between clubs (before Stage 4).
- Per-competition packages.
- Download limits and add-on price; sponsor slot format; ad-free price.
- LIGR and LiveU API access.
- Children's Online Privacy Code obligations for player names and clips (before Stage 1 ships).
