# Toppa platform

Clean build of the Toppa platform: **Watch** (live streams and replays), **Hub** (analysis for coaches) and **Staff** (ops, MCR, repository), in one monorepo with shared packages.

Start here:

- `docs/PLATFORM_PLAN.md`: what we're building and in what stages
- `AGENTS.md`: the rules every developer and AI tool follows
- `docs/ARCHITECTURE.md` and `docs/adr/`: how it fits together

## Run locally

Requires Node 22.

```bash
npm install
cp apps/watch/.env.example apps/watch/.env.local   # repeat for hub and staff
npm run dev:watch   # http://localhost:3000
npm run dev:hub     # http://localhost:3001
npm run dev:staff   # http://localhost:3002
```

## Before opening a pull request

```bash
npm run check   # format, lint, types, tests, build
```

A pre-commit hook formats and lints the files you change. CI runs `npm run check` on every pull request, and it must pass before merging.

## Deploying

Each app is its own Vercel project with its root directory set to `apps/watch`, `apps/hub` or `apps/staff`.
