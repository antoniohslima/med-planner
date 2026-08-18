# adaptive-planner

Adaptive Review Planner — a spaced-repetition study planner for medical-residency
candidates. Single Next.js (App Router) monorepo; separation is by directory, not
by deploy.

- **Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)
- **Boundary rules (read before any PR):** [BOUNDARY_RULES.md](BOUNDARY_RULES.md)
- **Phased build plan:** [Spec/init-prompt.md](Spec/init-prompt.md)

## Requirements

- **Node 22** — pinned in `.nvmrc`. Run `nvm install` (Next.js 16 + Vitest 4 need Node ≥ 20.9; the repo standardizes on 22).
- **Docker runtime** for the full local stack — one-time: `brew install colima docker`.

## Getting started (full local stack)

One command brings up everything — Docker (Colima) → Supabase local (Postgres +
Auth + Studio + Mailpit) → migrations → catalog → the app:

```bash
npm install
npm run local:up      # → http://localhost:3000  (Studio :54323, emails :54324)
```

Then open http://localhost:3000, create an account (email + password — no email
confirmation locally), finish onboarding, and the adaptive day plan appears. Stop
everything (data is preserved) with:

```bash
npm run local:down
```

`local:up` writes `.env.local` (gitignored) from the running Supabase stack. To
run only the Next dev server against an already-configured database, use
`npm run dev`.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run local:up` | Bring up the full local stack (Docker + Supabase + migrations + catalog) and run the app |
| `npm run local:down` | Stop the local stack (data preserved) |
| `npm run dev` | Start only the dev server (expects a configured `.env.local`) |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm test` | Vitest (`*.test.ts`, `*.prop.ts` under `src/`) |
| `npm run validate:catalog` | Validate `catalog/tree.json` |

## Layout

- `src/engine/` — PURE ZONE: `Snapshot → GeneratedPlan` (no I/O).
- `src/shared/` — shared kernel (logical clock, subject identity).
- `src/modules/` — business logic with I/O.
- `src/app/api/v1/` — thin route adapters (Zod → service → serialize).
- `src/db/` — Drizzle schema, migrations, client, seed.
