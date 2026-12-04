# ADR 0003: Video bytes never pass through Vercel

**Status:** Accepted (4 Dec 2026)

## Context

Vercel functions have small request-body and disk limits and short run times. Camera files are gigabytes, and some games arrive as several split files that must be joined.

## Decision

- Browsers upload directly to Bunny (TUS) using a short-lived upload token issued by a Staff route that checks `can()`.
- Downloads come from Bunny via signed URLs.
- Raw camera `_Part` files upload first to Bunny Storage under `raw/{fixture_id}/`. The joiner reads them from there, so a failed join can be rerun without re-uploading.
- Split files are joined by an ffmpeg worker on Bunny Magic Containers, started by an event and idempotent by asset ID. The joined file is written to `/{fixture_id}/{asset_id}.mp4` and sent to Bunny Stream.
- Storage keys are UUID paths, never game labels, so relabelling a game never moves a file.

## Consequences

- Vercel only handles small JSON requests, so it stays fast and cheap.
- The joiner is a separate small service with its own tests and logs.
