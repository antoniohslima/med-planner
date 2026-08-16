# Architecture — Adaptive Review Planner

> **Placeholder.** Paste the full architecture document (the `.docx` reference)
> here. Until then, [Spec/init-prompt.md](Spec/init-prompt.md) is the working
> source of truth for the phased build plan, data model, and formulas.

## Summary

A spaced-repetition study planner for medical-residency candidates. The system
is organized as a single Next.js monorepo, separated **by directory, not by
deploy**:

- **`src/engine/`** — a PURE ZONE. Given a typed `Snapshot`, it computes a
  `GeneratedPlan` (priority `importance × deficit × urgency × focusBoost`, where
  `importance` is driven by a subject's exam `incidence` and `weight` sets its
  review cadence; effective accuracy; plan composition under three constraints).
  No I/O, no clock, no env.
- **`src/shared/`** — shared kernel (logical clock with a 03:00 cutoff, opaque
  `subject_id` identity).
- **`src/modules/`** — business logic with I/O (catalog, active-set, review-log,
  subject-progress, day-plan, streak, reconciliation, onboarding, progress,
  account). Modules talk through interfaces, never each other's tables.
- **`src/app/api/`** — thin (~10-line) adapters: validate with Zod, call a
  service, serialize.
- **`src/db/`** — Drizzle schema, migrations, client, seed.

See [BOUNDARY_RULES.md](BOUNDARY_RULES.md) for the invariants every PR must
respect.

## Build phases

Detailed phase-by-phase work order lives in
[Spec/init-prompt.md](Spec/init-prompt.md):

- **Phase 0** — the pure engine (this scaffold + formulas + property tests).
- **Phase 1** — walking skeleton (DB schema, auth, catalog, onboarding, day
  open, review-log, minimal UI).
- **Phase 2** — time passes (reconciliation, streak, freeze).
- **Phase 3** — visibility (progress, undo, defer/discard).
- **Phase 4** — polish (real frontend).
