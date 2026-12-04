# Architecture review brief (for Gemini or any outside reviewer)

Paste the prompt below into Gemini with these files attached or linked: `docs/PLATFORM_PLAN.md`, `docs/ARCHITECTURE.md`, `docs/adr/*`, `AGENTS.md`, `docs/SALVAGE.md`, `packages/auth/src/can.ts` and `packages/db/src/game-label.ts`. Record the useful findings as issues labelled `review`, and any accepted change as a new ADR.

---

You are a senior software architect reviewing the architecture of a sports video platform before the main build starts. The repo scaffold exists; sign-in, the database schema and video are next. Be specific and critical; I want problems found now, not praise.

**Context:** Toppa films school and club sport in Australia with trained camera operators who also score the game. Nothing is live yet; the platform is a clean rebuild, launched in stages, internally first. One monorepo (npm workspaces, Next.js 16 on Vercel, TypeScript strict) holds four separately deployed apps:

- **Toppa Live** (`apps/watch`): public and paid live streams and replays.
- **Toppa Analysis Hub** (`apps/hub`): coach video analysis using Sportscode XML, sharing with the opposition and leagues, stats.
- **Toppa Portal** (`apps/staff`): staff-only fixtures, operations, live control room, video repository.
- **Public site** (`apps/site`, `toppa.com.au`): static pages and links only; lint blocks it from importing anything but the UI package.

Shared packages: `@toppa/ui` (design system), `@toppa/auth` (sign-in and one access policy, `can()`), `@toppa/db` (shared IDs, generated game labels). Other stack: Supabase (Postgres, Auth, row-level security), Bunny Stream and Storage, Stripe, LIGR for broadcast graphics, LiveU for capture, Monday.com and Deputy for operations. Users include children (school sport), so privacy matters. The build team is one part-time developer plus two AI coding tools (Claude and Cursor) that share one rulebook (`AGENTS.md`) and hand work to each other through GitHub pull requests. A hard requirement: an error in one app must never take down another.

**Please review and answer:**

1. **Structure:** is one monorepo with four separately deployed apps and shared packages the right shape for this team size? What would you change?
2. **Isolation:** where could a failure in one app or package still spread to the others (shared database, shared packages, shared sign-in, build pipeline)? How would you contain each?
3. **Access control:** is a single `can(person, action, game)` policy mirrored in Postgres row-level security sound? What cases does `can.ts` miss? How should we keep the TypeScript policy and the SQL policies from drifting apart?
4. **Sign-in across subdomains:** one Supabase session cookie on the parent domain for Toppa Live, the Analysis Hub and the staff-only Portal. Risks (especially for the Portal)? Better approach?
5. **Video:** signed short-lived playback links with silent token refresh for 90-minute live games, direct browser-to-Bunny uploads, and an ffmpeg joiner on Bunny Magic Containers. Weak points? Failure modes on game day?
6. **Payments:** Stripe passes (per game, tournament, season, finals), paid downloads, an ad-free option, and club revenue share on net receipts. What could go wrong with idempotency, refunds, chargebacks or GST?
7. **Data spine:** fixture ID as the key carried everywhere (Monday, Bunny file names, LIGR, Stripe, XML imports), with generated game labels. Gaps or risks?
8. **Reliability:** what monitoring, alerting and rollback would you insist on before parents pay to watch?
9. **Privacy:** children's names tied to video clips. What should the design do differently to meet Australia's Children's Online Privacy Code?
10. **Build order:** Foundations → Fixtures → Repository → Capture/live → Toppa Live → Analysis Hub → Stats. Would you reorder anything?
11. **Working with AI coding tools:** what guardrails would you add to keep two AI tools from producing inconsistent or fragile code?

For each answer give: the risk, how likely and how serious it is, and a concrete recommendation. Finish with the top five changes you would make before building sign-in and the database.
