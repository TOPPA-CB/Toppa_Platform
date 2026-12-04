# ADR 0003: Video bytes never pass through Vercel

**Status:** Accepted (4 Dec 2026)

## Context

Vercel functions have small request-body and disk limits and short run times. Camera files are gigabytes, and some games arrive as several split files that must be joined.

## Decision

- Browsers upload directly to Bunny (TUS) using a short-lived upload token issued by a Staff route that checks `can()`.
- Downloads come from Bunny via signed URLs.
- Split files are joined by an ffmpeg worker on Bunny Magic Containers, started by an event and idempotent by asset ID.

## Consequences

- Vercel only handles small JSON requests, so it stays fast and cheap.
- The joiner is a separate small service with its own tests and logs.
