# Architecture

How the pieces connect. **What** we build and the product decisions live in `PLATFORM_PLAN.md`; the engineering rules and data spine in `AGENTS.md`; who can do what in the access migration. This file doesn't repeat them (see `AGENTS.md` section 1).

## System context

```
                 ┌──────────── Monday (jobs, crew, grounds) ◄── ops engine ──► Deputy (shifts, read-only)
                 │                       ▲ fixture ID
                 │                       │
  LiveU ──► LIGR (graphics) ──┐          │                        raw/{fixture_id}/ parts
  LiveU / camera (direct) ────┼──► Bunny Stream + Storage ◄── uploads (browser → Bunny)
                              │          ▲          ▲              joiner (Magic Containers)
                              │          │ signed links only
   ┌──────────────────────────┴──────────┴──────────────────────────────────────┐
   │  Toppa Live (public, paid)   Toppa Analysis Hub (coaches, analysts, leagues)  │
   │  Toppa Portal (staff only: ops, MCR, repository)                              │
   │      └──── shared packages: ui · player · auth · db · integrations ────────┘ │
   └──────────────────────────────────┬───────────────────────────────────────────┘
                                      │
              Supabase (Postgres: tables + public.can() + RLS; Auth)  ── Stripe (payments, webhooks)

   Site (toppa.com.au): static pages; Sign in links go to Toppa Live and Toppa Analysis Hub only (not the Portal); uses only the ui package
```

## Apps

| App | Users | Main jobs | Why it's separate |
|---|---|---|---|
| Toppa Live (`apps/watch`) | Parents, fans, public | Browse, buy passes, watch live and replays | Game-day traffic spikes; must keep running if another app has a bad deploy |
| Toppa Analysis Hub (`apps/hub`) | Coaches, analysts, leagues | Review, codes, playlists, sharing, stats | Heavy UI; deploys often during analysis work |
| Toppa Portal (`apps/staff`) | Toppa staff, operators | Fixtures, MCR, uploads, repository, alerts | Internal tools; can change daily without risk to customers |
| Site (`apps/site`) | Anyone | What Toppa does, book a demo, help, sign-in links; Toppa Academy shell | No data, sign-in, video or payments; nothing depends on it |

All four are separate Vercel projects. The three signed-in apps share one Supabase project and the same packages.

**When something fails:** every app has an `error.tsx` and a `global-error.tsx` that show the shared `ErrorScreen` from `@toppa/ui`. People see "Something went wrong", a Try again button and a reference code that support can match to the server logs. Error details never reach the browser. Every app sends the shared `securityHeaders()` (HSTS, nosniff, no framing by other sites, no camera, microphone or location); the Portal also tells search engines not to index it. A script Content-Security-Policy arrives with sign-in, because it needs per-request nonces.

## Sign-in

- **Toppa Live and the Hub** share one cookie on the parent domain (`AUTH_COOKIE_DOMAIN=.toppa.com.au`), so a coach who also buys passes signs in once.
- **Toppa Portal** leaves `AUTH_COOKIE_DOMAIN` empty, so its cookie is host-only and a customer session never opens it. `toppa_admin` and `toppa_staff` must reach Supabase assurance level `aal2` (a second factor) before any Portal page or route runs. The database enforces the same thing: without `aal2` in the sign-in token, admin and staff roles grant nothing extra anywhere.

## Access

The rules are one Postgres function, `public.can(action, fixture, owner_club)`. Server code calls it through `can()` in `@toppa/auth/server`. For speed on long lists, row-level security on `fixtures` and `public.hub_games()` use set-based versions of the same rules (one query per page, not one check per game); `public.can_manage_club()` covers the Super Admin's club settings. CI runs the policy matrix in an in-memory Postgres (PGlite) as Supabase's own `anon` and `authenticated` roles, and for every persona and game proves that what row-level security shows equals what `can()` and `hub_games()` allow, so the set-based versions can't drift.

## Video

- **Upload:** the browser uploads straight to Bunny with a short-lived token from a Portal route. Raw camera `_Part` files land in Bunny Storage under `raw/{fixture_id}/`. Vercel never handles video bytes.
- **Before stitching:** `ffprobe` confirms every part matches on codec, profile, resolution, frame rate, timebase, audio sample rate and channel layout, and that each part's audio and video lengths differ by under 50 ms. If not, the joiner re-encodes at near-lossless quality instead of copying, so half-time stops can't build up audio drift.
- **Join:** an ffmpeg worker on Bunny Magic Containers stitches the parts into **one file per camera angle without re-encoding** (`ffmpeg -f concat -c copy -fflags +genpts -movflags +faststart`: no quality loss, minutes not hours). Started by an event; idempotent by asset ID; a failed join reruns from the raw parts.
- **Master in Bunny Storage, viewing versions in Bunny Stream:** the joined master lives in Bunny Storage at `/{fixture_id}/{asset_id}.mp4` and is what coaches download. A copy goes to Bunny Stream with **"Keep Original Files" off**, so Stream holds only the 360p/720p/1080p viewing versions, with aligned keyframes. Replacing the master later never touches Stream, so there's no second encode and nothing drifts against Sportscode timings.
- **Check before raw parts are deleted:** the video and every audio track (including the ref mic) exist and aren't silent; frames at the start, middle and end decode cleanly; the master's duration equals the sum of the parts within ±500 ms; Stream has finished encoding. Only then does the verification period start (the plan, "Repository").
- **Compress (Stage 2b):** once real weekends are flowing, a background job re-encodes each master to the plan's compressed quality and, after the same checks, replaces it in Storage. Nobody waits for it.
- **Storage keys** are UUID paths. Game labels are only for screens and download filenames, so relabelling never moves a file.
- **Play:** a server route calls `can("watch")` once, then issues a signed **playback session** (`issuePlaybackSession`, with a unique `sid` per press of play). For a live game it lasts until 3 hours after the scheduled end (rain delays, extra time), and at least 4 hours; for a replay, 4 hours. Every few minutes the player swaps it for a fresh Bunny token; that swap checks only the signature (`verifyPlaybackSession`) plus two fast lookups in a small key-value store: the account's active `sid`s (two screens at once) and a takedown flag for the game. It never touches Postgres, so a database hiccup can't cut off a paying viewer mid-game. Sessions aren't tied to an IP address (parents switch from Wi-Fi to 5G). A refund takes effect at the next press of play. The signing secret can be changed without cutting anyone off: the old one stays valid as `PLAYBACK_SESSION_SECRET_PREVIOUS` until sessions expire.
- **Versions:** each game has assets with roles and a match-clock offset, so angles line up.

## Payments

- **Checkout:** idempotency key `checkout:{user_id}:{product_id}:{attempt_id}` (`checkoutIdempotencyKey()`), so a double-click or retry never creates two charges.
- **Webhook:** verified by signature; `event.id` recorded and any repeat skipped. A successful payment writes `ledger_entries` (integer cents: amount, GST, Stripe fee) and then `entitlements`; a paid download writes both a `watch` and a `download` row, because the download includes watching. Refunds are new ledger rows that remove the entitlement.
- **Statements:** monthly revenue share is calculated from the ledger on net receipts.

## Integrations

`@toppa/integrations`, one server-only subpath per service, each with: a typed client, idempotency keys on writes, retries with back-off, a dry-run mode, and recorded-response tests. Webhooks (Stripe, Bunny) are verified and processed once.

## Environments

Local → staging (Supabase staging, Bunny test library, Stripe test mode) → production. CI runs every check on each pull request, plus the access rules again on a real Postgres 17 server (including two requests racing for the last free seat); `main` only accepts a pull request once they pass. Dependabot opens grouped dependency updates weekly, and they go through the same checks. Every pull request gets Vercel preview deployments. Production deploys are frozen Friday 6pm to Sunday 10pm in season.
