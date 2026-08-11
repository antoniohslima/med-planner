# Catalog — curation rules

`tree.json` is the **source of truth** for the study catalog. It is validated in
CI ([validate-catalog](../scripts/validate-catalog.ts)) and published to the
database by [publish-catalog](../scripts/publish-catalog.ts).

> Placeholder — full rules land in PROMPT 8. The intent below is fixed.

## Node shape

```json
{
  "id": "im-cardio-af",
  "parent_id": "im-cardio-arr",
  "name": "Atrial fibrillation",
  "weight": 4,
  "incidence": 3.2
}
```

## Rules

1. **Depth ≤ 4.** Area → system → topic → subject.
2. **Subjects** must have a `weight` (1–5) and an `incidence`.
3. **Intermediate nodes** must NOT have a `weight`.
4. **IDs are unique** and stable — they are opaque `subject_id`s once published.
5. **No split/merge across versions.** Renaming a subject's meaning breaks user
   history; validation compares against the live version and fails on
   split/merge.
6. `parent_id` is `null` only for top-level areas.

## Workflow

1. Edit `tree.json`.
2. `npm run validate:catalog` (also runs in CI on any `catalog/**` change).
3. Merge → `publish-catalog` loads the new version into the database.
