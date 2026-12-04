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

**When something fails:** every app has an `error.tsx` and a `global-error.tsx` that show the shared `ErrorScreen` from `@toppa/ui`. People see "Something went wrong", a Try again button and a reference code that support can match to the server logs. Error details never reach the browser. Every app sends the shared `securityHeaders()` (HSTS, nosniff, no framing by any site, no camera, microphone or location); the Portal also tells search engines not to index it. Content-Security-Policy: see below.

## Sign-in

- **Toppa Live and the Hub** share one cookie on the parent domain (`AUTH_COOKIE_DOMAIN=.toppa.com.au`), so a coach who also buys passes signs in once.
- **Toppa Portal** leaves `AUTH_COOKIE_DOMAIN` empty, so its cookie is host-only and a customer session never opens it. `toppa_admin` and `toppa_staff` must reach Supabase assurance level `aal2` (a second factor) before any Portal page or route runs. The database enforces the same thing: without `aal2` in the sign-in token, admin and staff roles grant nothing extra anywhere. So nobody lands on an empty Portal, its `proxy.ts` checks `getAuthenticatorAssuranceLevel()` for staff and admins and redirects: `nextLevel` `aal1` (no second factor set up yet) → `/mfa-enroll`; `nextLevel` `aal2` with `currentLevel` `aal1` (set up, not yet entered this session) → `/mfa-verify`.

## Content-Security-Policy

- **Static pages (the Site, and every app until its `proxy.ts` lands):** `securityHeaders()` sends `STATIC_CSP`. Pages built ahead of time can't carry a per-request nonce, so it allows Next.js's inline bootstrap scripts (`script-src 'self' 'unsafe-inline'`), as Next's own guide says ("Without Nonces"). A stricter `script-src 'self'` was tested: it blocked 13 framework scripts and the site stopped working. The Site stays fully static and CDN-cached.
- **Toppa Live, the Hub and the Portal, from the sign-in pull request:** each app's `proxy.ts` sets a nonce policy and the app's `next.config.ts` switches to `securityHeaders({ staticCsp: false })`. Two CSP headers would both apply and block each other's scripts, so exactly one source sends it. All three apps implement it identically:
  - Nonce: `Buffer.from(crypto.randomUUID()).toString("base64")`, new per request.
  - Set `Content-Security-Policy` on both the forwarded request headers (Next.js reads the nonce from there and stamps its own scripts) and the response, plus `x-nonce` on the request headers.
  - Add `'unsafe-eval'` to `script-src` only when `NODE_ENV === "development"`.
  - Skip static assets and prefetches in the proxy matcher (`_next/static`, `_next/image`, `favicon.ico`).
  - Directives, so the player (`hls.js`), direct Bunny uploads, Supabase Auth and Realtime, and Stripe Checkout redirects all work:

    ```
    default-src 'self';
    script-src 'self' 'nonce-{nonce}' 'strict-dynamic';
    style-src 'self' 'unsafe-inline';
    connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.b-cdn.net https://video.bunnycdn.com https://*.storage.bunnycdn.com;
    media-src 'self' blob: https://*.b-cdn.net;
    worker-src 'self' blob:;
    img-src 'self' data: blob: https://*.b-cdn.net;
    form-action 'self' https://checkout.stripe.com;
    frame-ancestors 'none'; object-src 'none'; base-uri 'self'
    ```

    `style-src 'unsafe-inline'` is for inline styles (the error screen, player overlays); `blob:` in `media-src` and `worker-src` is what `hls.js` needs.
  - Nonce pages render on every request (no static generation). That is expected for signed-in apps.
  - The sign-in pull request adds a browser test like the one above: zero CSP violations and a working page, in each app.

## Access

The rules are one Postgres function, `public.can(action, fixture, owner_club)`. Only three functions are callable through the Supabase API: `can` (anyone), `can_manage_club` and `hub_games` (signed in). Internal helpers live in the `app_hidden` schema, which the API doesn't expose; a test checks exactly which roles can call what, starting from hosted Supabase's default grants. Server code calls it through `can()` in `@toppa/auth/server`. For speed on long lists, row-level security on `fixtures` and `public.hub_games()` use set-based versions of the same rules (one query per page, not one check per game); `public.can_manage_club()` covers the Super Admin's club settings. CI runs the policy matrix in an in-memory Postgres (PGlite) as Supabase's own `anon` and `authenticated` roles, and for every persona and game proves that what row-level security shows equals what `can()` and `hub_games()` allow, so the set-based versions can't drift.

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

Local → staging (Supabase staging, Bunny test library, Stripe test mode) → production. CI runs every check on each pull request, plus the access rules again on a real Postgres 17 server (including two requests racing for the last free seat); `main` only accepts a pull request once they pass, and runs on `main` are never cancelled part-way. When a migration lands on `main`, `deploy-staging-db.yml` previews it (`supabase db push --dry-run`) and applies it to staging, one run at a time and never cancelled halfway; it skips with a notice until the `SUPABASE_STAGING_DB_URL` secret is set on the GitHub `staging` environment. Production migrations are a separate, human-approved step (not built yet). Dependabot opens grouped dependency updates weekly, and they go through the same checks. Every pull request gets Vercel preview deployments. Production deploys are frozen Friday 6pm to Sunday 10pm in season. Production Supabase runs on the Pro plan with point-in-time recovery; staging is on the free tier and pauses after a week idle (restore it from the dashboard). Supabase Auth sends its emails through Resend's SMTP, not the built-in sender. Every app reports errors to Sentry (no personal data in events).
