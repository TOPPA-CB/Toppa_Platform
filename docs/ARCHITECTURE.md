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

## Sign-in

- **Toppa Live and the Hub** share one cookie on the parent domain (`AUTH_COOKIE_DOMAIN=.toppa.com.au`), so a coach who also buys passes signs in once.
- **Toppa Portal** leaves `AUTH_COOKIE_DOMAIN` empty, so its cookie is host-only and a customer session never opens it. `toppa_admin` and `toppa_staff` must reach Supabase assurance level `aal2` (a second factor) before any Portal page or route runs.

## Access

The rules are one Postgres function, `public.can(action, fixture, owner_club)`. Server code calls it through `can()` in `@toppa/auth/server`; row-level security policies call the same function; `public.hub_games()` lists a person's Hub games, including locked ones. CI runs the policy matrix against the real function in an in-memory Postgres (PGlite), so there's nothing to keep in sync.

## Video

- **Upload:** the browser uploads straight to Bunny with a short-lived token from a Portal route. Raw camera `_Part` files land in Bunny Storage under `raw/{fixture_id}/`. Vercel never handles video bytes.
- **Join:** an ffmpeg worker on Bunny Magic Containers stitches the parts into **one file per camera angle without re-encoding** (a straight copy, so no quality loss and minutes, not hours). Only if the parts don't match (different camera settings) does it re-encode, at near-lossless quality. Started by an event; idempotent by asset ID; a failed join reruns from the raw parts.
- **Encode for viewing:** the joined file is sent to Bunny Stream, which makes the streaming versions (up to 1080p) and keeps the uploaded file as the original ("Keep Original Files" on).
- **Compress:** after the game is viewable, a background job on Magic Containers re-encodes the master to the plan's compressed quality and, once it passes the checks below, swaps it in for the camera original. Nobody waits for it.
- **Check before anything is deleted:** Stream has finished encoding; the joined file's duration matches the parts within a second; a staff member hasn't flagged it. Only then does the verification period start (the plan, "Repository").
- **Storage keys** are UUID paths. Game labels are only for screens and download filenames, so relabelling never moves a file.
- **Play:** a server route calls `can("watch")` once, then issues a signed **playback session** (`issuePlaybackSession`) lasting until 30 minutes after a live game's scheduled end, or 4 hours for a replay. Every few minutes the player swaps it for a fresh Bunny token; that swap only checks the session's signature (`verifyPlaybackSession`), never the database. A database hiccup can't cut off a paying viewer mid-game. A refund takes effect at the next press of play. Two concurrent streams per account.
- **Versions:** each game has assets with roles and a match-clock offset, so angles line up.

## Payments

- **Checkout:** idempotency key `checkout:{user_id}:{product_id}:{attempt_id}` (`checkoutIdempotencyKey()`), so a double-click or retry never creates two charges.
- **Webhook:** verified by signature; `event.id` recorded and any repeat skipped. A successful payment writes `ledger_entries` (integer cents: amount, GST, Stripe fee) and then `entitlements`. Refunds are new ledger rows that remove the entitlement.
- **Statements:** monthly revenue share is calculated from the ledger on net receipts.

## Integrations

`@toppa/integrations`, one server-only subpath per service, each with: a typed client, idempotency keys on writes, retries with back-off, a dry-run mode, and recorded-response tests. Webhooks (Stripe, Bunny) are verified and processed once.

## Environments

Local → staging (Supabase staging, Bunny test library, Stripe test mode) → production. Every pull request gets Vercel preview deployments. Production deploys are frozen Friday 6pm to Sunday 10pm in season.
