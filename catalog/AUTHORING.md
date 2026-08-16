# Catalog authoring guide

How the study catalog is built and how to extend it. The catalog is a versioned
tree of **subjects** (leaves) grouped under areas/systems. `catalog/tree.json` is
the single source of truth; it is validated in CI and published to the database
by the existing pipeline. This guide documents the pattern so new subjects and
areas stay consistent with what is already there.

The initial tree was generated from the curated incidence document(s) in
[`sources/`](./sources) (Pediatria + Ginecologia e Obstetrícia). More areas will
be added the same way.

---

## 1. The model

A node is one of:

```jsonc
// intermediate node (área / sistema / subgrupo) — groups subjects, no metrics
{ "id": "ped-cardiologia", "parent_id": "ped", "name": "Cardiologia" }

// subject (leaf) — the atomic unit that gets reviewed
{ "id": "ped-cardiologia-cardiopatias-congenitas", "parent_id": "ped-cardiologia",
  "name": "Cardiopatias Congênitas", "weight": 5, "incidence": 4 }
```

- The tree is a **flat array**; hierarchy is expressed only through `parent_id`.
- A node is a **subject** iff no other node names it as a `parent_id`.
- **Depth ≤ 4:** `área (1) → sistema (2) → subgrupo (3) → subject (4)`. A subject
  may sit directly under a sistema (depth 3) when there is no subgrupo.
- Names are **Portuguese** (the end user is a Brazilian resident-exam student).
- `parent_id` is `null` only for áreas (roots).

### Levels

| Level | Role | `parent_id` | Metrics |
|---|---|---|---|
| Área | Top division (`Pediatria`, `Ginecologia e Obstetrícia`) | `null` | none |
| Sistema / sub-área | Specialty or major division (`Cardiologia`, `Ginecologia`) | área | none |
| Subgrupo | Optional finer grouping (`Doenças Exantemáticas`, `O Parto`) | sistema | none |
| Subject | Reviewed topic (`Bronquiolite`) | subgrupo or sistema | `weight` + `incidence` |

---

## 2. `weight` and `incidence`

Both are required on every subject and forbidden on intermediate nodes. They are
**distinct signals with distinct engine roles**:

- **`incidence`** — how frequently the subject appears in the target exams. Drives
  `importance` in the priority formula: `importance = incidence / NEUTRAL_INCIDENCE`
  (`NEUTRAL_INCIDENCE = 2.5`, in `src/engine/calculate-priority.ts`). Higher
  incidence ⇒ higher priority.
- **`weight`** (1–5) — how often the subject should be revisited (knowledge-decay
  speed). Indexes the review-interval tables (`TARGET_INTERVALS`, `MAX_INTERVALS`)
  and the mandatory-review threshold. Higher weight ⇒ shorter intervals ⇒ reviewed
  more often.

### Tier → (weight, incidence)

The source documents grade each subject with a star **tier**; the importer maps
it as below. When adding subjects by hand, use the same mapping (values are
tunable — change them here and in the importer together):

| Tier | ★ | `weight` | `incidence` |
|---|---|---|---|
| Maior Incidência | ★★★★ | 5 | 4 |
| Alta Incidência  | ★★★☆ | 4 | 3 |
| Baixa Incidência | ★★☆☆ | 3 | 2 |
| Menor Incidência | ★☆☆☆ | 2 | 1 |

`weight` 1 is intentionally reserved for future negligible subjects.

---

## 3. Subject IDs (slugs)

IDs are **opaque and immutable once published** — review history (`review_log`,
`subject_progress`, `active_set`, `plan_item`) is keyed by `subject_id`, and the
publish pipeline rejects a subject that disappears or turns into an intermediate
node (`diffAgainstLiveSubjects`).

Scheme: `{area-prefix}-{...ancestor slugs}-{subject slug}`, where each slug is the
name ASCII-normalized (strip accents, lowercase, non-alphanumeric → `-`). Area
prefixes: `ped` (Pediatria), `go` (Ginecologia e Obstetrícia).

```
ped-cardiologia-cardiopatias-congenitas
go-ginecologia-ginecologia-endocrina-contracepcao
```

Never renumber or re-slug an existing published subject. If a name is corrected
cosmetically, keep the original `id`.

---

## 4. Source-document format (for the importer)

Each `.docx` in `sources/` encodes the hierarchy **purely by font size** (`w:sz`),
consistently across areas. `scripts/import-incidence-catalog.ts` classifies each
paragraph:

| `w:sz` | Meaning |
|---|---|
| ≥ 40 | Área (root) |
| 30 | Tier header (★ count → weight/incidence; **not** a node) |
| 24 | Sistema / sub-área |
| 20 | Subgrupo |
| 22 with a leading `•` | Subject |
| 22 without a bullet | Intro/legend line — ignored |

The same sistema/subgrupo recurs under several tiers; the importer **merges them
into one node** (keyed by path) and each subject keeps the incidence of the tier
it appears in. Duplicate subjects across tiers keep the **highest** incidence.

---

## 5. Adding content

### A new area (or more subjects) from a document
1. Confirm the `.docx` follows the font-size convention in §4.
2. For a new area, add its `{ prefix, name }` to the `AREAS` map in
   `scripts/import-incidence-catalog.ts` (otherwise it falls back to a slug prefix
   and the raw title).
3. Drop the file in `catalog/sources/` and run:
   ```bash
   npx tsx scripts/import-incidence-catalog.ts
   ```
   It regenerates `catalog/tree.json` from **all** sources and self-validates.

### By hand
Edit `catalog/tree.json` directly, following §1–§3. Intermediate nodes carry no
metrics; subjects carry both.

### Then, always
```bash
npm run validate:catalog   # Zod + structural rules (also runs in CI)
```
Publishing a new immutable version to the database (`npm run publish:catalog`,
needs `DATABASE_URL`) is a deploy step — see [DEPLOY.md](../DEPLOY.md).

---

## 6. Guardrails

The importer fails loudly on: a subject with no sistema/subgrupo parent, a subject
outside any tier, an unrecognized tier line, or a tree deeper than 4. The
validator additionally enforces unique IDs, resolvable parents, no cycles, and the
subject/intermediate metric invariants.
