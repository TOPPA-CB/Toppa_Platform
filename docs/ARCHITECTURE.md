# Architecture

Target architecture for the Toppa platform. The plan (`PLATFORM_PLAN.md`) says what we build and why; this file says how the pieces fit. Decisions with real trade-offs are recorded in `docs/adr/`.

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
   │      └──── shared packages: ui · player · auth/can() · db · integrations ────┘ │
   └──────────────────────────────────┬───────────────────────────────────────────┘
                                      │
                        Supabase (Postgres + RLS + Auth)  ── Stripe (payments, webhooks)

   Site (toppa.com.au): static pages; Sign in links go to Toppa Live and Toppa Analysis Hub only (not the Portal); uses only the ui package
```

## Apps

| App | Users | Main jobs | Isolation reason |
|---|---|---|---|
| Toppa Live (`apps/watch`) | Parents, fans, public | Browse, buy passes, watch live and replays | Game-day traffic spikes; must keep running if another app has a bad deploy |
| Toppa Analysis Hub (`apps/hub`) | Coaches, analysts, leagues | Review, codes, playlists, sharing, stats | Heavy UI; deploys often during analysis work |
| Toppa Portal (`apps/staff`) | Toppa staff, operators | Fixtures, MCR, uploads, repository, alerts | Internal tools; can change daily without risk to customers |
| Site (`apps/site`) | Anyone (the public front door) | What Toppa does, book a demo, help, sign-in links; Toppa Academy shell | No data, sign-in, video or payments; nothing depends on it (ADR 0004) |

All four are separate Vercel projects. Toppa Live, Toppa Analysis Hub and Toppa Portal use one Supabase project and the same packages. The Site uses only the design system.

## Sign-in

- **Toppa Live and Toppa Analysis Hub** share one sign-in cookie on the parent domain, so a coach who also buys passes signs in once.
- **Toppa Portal** uses a **host-only** cookie on its own subdomain, so a stolen customer session never opens the Portal. `toppa_admin` and `toppa_staff` must reach Supabase assurance level `aal2` (a second factor) before any Portal page or route runs; operators and analysts need a Toppa role.

## Access

`can(person, action, game)` in `packages/auth` is the single policy (ADR 0005). Postgres row-level security implements the same policy so data the person can't have never leaves the database; both are tested against `packages/auth/test/policy-matrix.json`. Server routes check `can()` before issuing anything (signed playback links, downloads, uploads). Deny by default; withdrawn games are checked first.

## Video

- **Upload:** the browser uploads straight to Bunny using a short-lived upload token from a Portal route. Raw camera `_Part` files go to Bunny Storage under `raw/{fixture_id}/`. Vercel never handles video bytes.
- **Join:** an ffmpeg worker on Bunny Magic Containers reads the raw parts, writes the joined file to `/{fixture_id}/{asset_id}.mp4` and sends it to Bunny Stream. Started by an event, idempotent by asset ID; a failed join reruns without re-uploading.
- **Storage keys** are UUID paths. Game labels are only for screens and download filenames, so relabelling never moves a file.
- **Play:** a server route checks `can()`, then returns a short-lived signed URL (Bunny token auth). Live players refresh the token silently. Two concurrent streams per account.
- **Versions:** each game has assets with roles and a match-clock offset, so angles line up.

## Payments

- **Checkout:** a server route creates a Stripe Checkout session with idempotency key `checkout:{user_id}:{product_id}:{attempt_id}`, so a double-click or retry never creates two charges.
- **Webhook:** verified by signature; `event.id` is recorded and any repeat is skipped. A successful payment writes `ledger_entries` (integer cents: amount, GST, Stripe fee) and then `entitlements`. Refunds are new ledger rows that end the entitlement.
- **Statements:** monthly revenue share is calculated from the ledger on net receipts.

## Integrations

`@toppa/integrations` has one server-only subpath per outside service (`/bunny`, `/stripe`, `/monday`, `/ligr`, `/deputy`), each with: a typed client, idempotency keys on writes, retries with back-off, a dry-run mode, and recorded-response tests. Webhooks (Stripe, Bunny) are verified and processed once.

## Records

`events` and `ledger_entries` are append-only: no updates or deletes, enforced by database permissions. Access grants (`entitlements`), shares (`shares`) and analysis codes (`analysis_clips`) are their own tables.

## Environments

Local → staging (Supabase staging, Bunny test library, Stripe test mode) → production. Every pull request gets Vercel preview deployments. Production deploys are frozen Friday 6pm to Sunday 10pm in season.
