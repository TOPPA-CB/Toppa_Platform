# Salvage list: what comes across from `TOPPA-CB/live`

Nothing is live yet, so this platform is a clean build. Pieces of the earlier build come across only when they already meet the rules in `AGENTS.md`, and are tidied as they move. Fill this in during Sprint 0; update it when a piece is moved.

| Area (old repo) | Decision | Notes | Moved in |
|---|---|---|---|
| Brand tokens (`app/globals.css`) and shell components (`components/shell/`) | Bring across | Into `packages/ui` | |
| Bunny TUS upload (`cursor/bunny-vod-tus-upload` branch) | Review | Bring across if it uploads browser-to-Bunny with a server-issued token | |
| Toppa Score scorer screens | Review | Bring across UI; rewire events to the events log | |
| Organisation / team setup and branding preview | Review | Bring across UI; re-key to club and team IDs | |
| Fixture Coder naming rules | Done | Re-implemented and tested as `gameLabel()` in `packages/db` | Sprint 0 |
| Access rules, public RLS policy, client-side paywall | Leave behind | Replaced by `can()` and RLS (ADR 0002) | |
| Public live streams, token-free playback | Leave behind | Replaced by signed playback (ADR 0002) | |
| Stripe checkout, unlock and webhook routes | Leave behind | Rebuilt in Stage 4 with payment checks | |
| Analysis player and XML importer | Leave behind | Rebuilt in Stage 5 to the player rules | |
| Free-text team names in `matches` | Leave behind | Replaced by IDs and the code list | |
