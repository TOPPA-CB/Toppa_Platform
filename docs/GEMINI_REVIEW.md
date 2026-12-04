# Architecture review brief (for Gemini or any outside reviewer)

Paste the prompt below into Gemini with these files attached or linked: `docs/PLATFORM_PLAN.md`, `docs/ARCHITECTURE.md`, `docs/adr/*`, `AGENTS.md`, and optionally `packages/auth/src/can.ts`. Record the useful findings as issues labelled `review`, and any accepted change as a new ADR.

---

You are a senior software architect reviewing the architecture of a sports video platform before the build starts. Be specific and critical; I want problems found now, not praise.

**Context:** Toppa films school and club sport in Australia with trained camera operators. The platform has three apps in one monorepo: Watch (public and paid live streams and replays), Hub (coach video analysis using Sportscode XML, sharing, stats) and Staff (fixtures, operations, live control room, video repository). Stack: Next.js 16 on Vercel, TypeScript, Supabase (Postgres, Auth, row-level security), Bunny Stream and Storage, Stripe, LIGR for broadcast graphics, LiveU for capture, Monday.com and Deputy for operations. It is built in stages and launched internally first. Users include children (school sport), so privacy matters. The build team is one part-time developer plus AI coding tools (Claude and Cursor).

**Please review and answer:**

1. **Structure:** is one monorepo with three separately deployed apps and shared packages the right shape for this team size? What would you change?
2. **Access control:** is a single `can(person, action, game)` policy mirrored in Postgres row-level security sound? What cases does `can.ts` miss? How should we keep the TypeScript policy and the SQL policies from drifting apart?
3. **Sign-in across subdomains:** one Supabase session cookie on the parent domain for three apps. Risks? Better approach?
4. **Video:** signed short-lived playback links with silent token refresh for 90-minute live games, direct browser-to-Bunny uploads, and an ffmpeg joiner on Bunny Magic Containers. Weak points? Failure modes on game day?
5. **Payments:** Stripe passes (per game, tournament, season, finals), paid downloads, and club revenue share on net receipts. What could go wrong with idempotency, refunds, chargebacks or GST?
6. **Data spine:** fixture ID as the key carried everywhere (Monday, Bunny file names, LIGR, Stripe, XML imports). Gaps or risks?
7. **Reliability:** what monitoring, alerting and rollback would you insist on before parents pay to watch?
8. **Privacy:** children's names tied to video clips. What should the design do differently to meet Australia's Children's Online Privacy Code?
9. **Build order:** Foundations → Fixtures → Repository → Capture/live → Watch → Hub → Stats. Would you reorder anything?
10. **Working with AI coding tools:** what guardrails would you add to keep two AI tools from producing inconsistent or fragile code?

For each answer give: the risk, how likely and how serious it is, and a concrete recommendation. Finish with the top five changes you would make before building starts.
