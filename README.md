# adaptive-planner

Adaptive Review Planner — a spaced-repetition study planner for medical-residency
candidates. Single Next.js (App Router) monorepo; separation is by directory, not
by deploy.

- **Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)
- **Boundary rules (read before any PR):** [BOUNDARY_RULES.md](BOUNDARY_RULES.md)
- **Phased build plan:** [Spec/init-prompt.md](Spec/init-prompt.md)

## Requirements

- **Node 20+** (Next.js 16 requires Node ≥ 20.9). Use `nvm use 20`.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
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
