# Catalog — curation rules

`tree.json` is the **source of truth** for the study catalog. It is validated in
CI ([validate-catalog](../scripts/validate-catalog.ts)) and published to the
database by [publish-catalog](../scripts/publish-catalog.ts).

The current tree is generated from the curated incidence spreadsheet in
[`sources/guia-incidencia-residencia.xlsx`](./sources) — see
[AUTHORING.md](./AUTHORING.md) for the full pattern (column → level mapping,
tier → weight/incidence, slug scheme, how to add rows or a new grande área).
Hand edits to `tree.json` are also allowed and must obey the rules below.

## Node shape

```json
{
  "id": "ped-cardiologia-cardiopatias-congenitas",
  "parent_id": "ped-cardiologia",
  "name": "Cardiopatias Congênitas",
  "weight": 5,
  "incidence": 4
}
```

## Rules

1. **Depth ≤ 4.** Área → sistema → subgrupo → subject.
2. **Subjects** must have a `weight` (1–5, review cadence) and an `incidence`
   (exam frequency, drives `importance` in the engine).
3. **Intermediate nodes** must NOT have a `weight` or `incidence`.
4. **IDs are unique** and stable — they are opaque `subject_id`s once published.
5. **No split/merge across versions.** Renaming a subject's meaning breaks user
   history; validation compares against the live version and fails on
   split/merge.
6. `parent_id` is `null` only for top-level areas.

## Workflow

1. Add/curate content — edit `sources/guia-incidencia-residencia.xlsx` and run
   `npx tsx scripts/import-incidence-xlsx.ts`, or hand-edit `tree.json`.
2. `npm run validate:catalog` (also runs in CI on any `catalog/**` change).
3. Merge → `publish-catalog` loads the new version into the database.
