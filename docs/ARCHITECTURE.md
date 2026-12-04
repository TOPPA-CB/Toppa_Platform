# Architecture

Target architecture for the Toppa platform. The plan (`PLATFORM_PLAN.md`) says what we build and why; this file says how the pieces fit. Decisions with real trade-offs are recorded in `docs/adr/`.

## System context

```
                 ┌──────────── Monday (jobs, crew, grounds) ◄── ops engine ──► Deputy (shifts, read-only)
                 │                       ▲ fixture ID
                 │                       │
  LiveU ──► LIGR (graphics) ──┐          │
  LiveU / camera (direct) ────┼──► Bunny Stream (live + VOD, token auth) ◄── uploads (browser → Bunny)
                              │          ▲                                   joiner (Magic Containers)
                              │          │ signed links only
   ┌──────────────────────────┴──────────┴──────────────────────────┐
   │  Watch (public, paid)   Hub (coaches, analysts, leagues)   Staff (ops, MCR, repository)  │
   │            └──────────── shared packages: ui · auth/can() · db · services ───────────┘   │
   └──────────────────────────────────┬──────────────────────────────┘
                                      │
                        Supabase (Postgres + RLS + Auth)  ── Stripe (payments, webhooks)

   Site (toppa.com.au): static pages; Sign in links go to Toppa Live and Toppa Analysis Hub only (not the Portal); uses only the ui package
```

## Apps

| App | Users | Main jobs | Isolation reason |
|---|---|---|---|
| Watch | Parents, fans, public | Browse, buy passes, watch live and replays | Game-day traffic spikes; must keep running if Hub or Staff has a bad deploy |
| Hub | Coaches, analysts, leagues | Review, codes, playlists, sharing, stats | Heavy UI; deploys often during analysis work |
| Staff | Toppa staff, operators | Fixtures, MCR, uploads, repository, alerts | Internal tools; can change daily without risk to customers |
| Site | Anyone (the public front door) | What Toppa does, book a demo, help, sign-in links; Toppa Academy shell | No data, sign-in, video or payments; nothing depends on it (ADR 0004) |

Watch, Hub and Staff use one Supabase project, one sign-in (cookie on the shared parent domain) and the same packages. The Site uses only the design system.

## Access

`can(person, action, game)` in `packages/auth` is the single policy. Postgres row-level security implements the same policy so data the person can't have never leaves the database. Server routes check `can()` before issuing anything (signed playback links, downloads, uploads). Deny by default.

## Video

- **Upload:** the browser uploads straight to Bunny (TUS) using a short-lived upload token from a Staff route. Vercel never handles video bytes.
- **Join:** split camera files are joined by an ffmpeg worker on Bunny Magic Containers, triggered by an event, idempotent by asset ID.
- **Play:** a server route checks `can()`, then returns a short-lived signed URL (Bunny token auth). Live players refresh the token silently. Two concurrent streams per account.
- **Versions:** each game has assets with roles and a match-clock offset, so angles line up.

## Integrations

One package per outside service, each with: a typed client, idempotency keys on writes, retries with back-off, a dry-run mode, and recorded-response tests. Webhooks (Stripe, Bunny) are verified and processed once.

## Environments

Local → staging (Supabase staging, Bunny test library, Stripe test mode) → production. Every pull request gets Vercel preview deployments. Production deploys are frozen Friday 6pm to Sunday 10pm in season.
