# Catalog authoring guide

How the study catalog is built and how to extend it. The catalog is a versioned
tree of **subjects** (leaves) grouped under **grandes áreas → especialidades →
subtemas**. `catalog/tree.json` is the single source of truth; it is validated
in CI and published to the database by the existing pipeline.

The tree is generated from the curated incidence spreadsheet in
[`sources/`](./sources) (`guia-incidencia-residencia.xlsx`). Hand edits to
`tree.json` are allowed but must obey the same rules.

---

## 1. The model

A node is one of:

```jsonc
// intermediate node (grande área / especialidade / subtema) — groups subjects, no metrics
{ "id": "cm-cardiologia", "parent_id": "cm", "name": "Cardiologia" }

// subject (leaf) — the atomic unit that gets reviewed
{ "id": "cm-cardiologia-sindrome-coronariana-aguda", "parent_id": "cm-cardiologia",
  "name": "Síndrome Coronariana Aguda", "weight": 5, "incidence": 4 }
```

- The tree is a **flat array**; hierarchy is expressed only through `parent_id`.
- A node is a **subject** iff no other node names it as a `parent_id`.
- **Depth ≤ 4:** `grande área (1) → especialidade (2) → subtema (3) → subject (4)`.
  A subject may sit directly under a especialidade (depth 3) when there is no
  subtema.
- Names are **Portuguese** (the end user is a Brazilian resident-exam student).
- `parent_id` is `null` only for grandes áreas (roots).

### Levels

| Level | Role | `parent_id` | Metrics |
|---|---|---|---|
| Grande Área | Top division (`Clínica Médica`, `Clínica Cirúrgica`, `Pediatria`, `Ginecologia e Obstetrícia`, `Preventiva & Social`) | `null` | none |
| Especialidade | Sub-área (`Cardiologia`, `Endocrinologia`) | grande área | none |
| Subtema | Optional finer grouping (`Distúrbios do Ritmo`) | especialidade | none |
| Subject | Reviewed topic (`Fibrilação Atrial`) | subtema or especialidade | `weight` + `incidence` |

---

## 2. `weight` and `incidence` (engine only)

Both are required on every subject and forbidden on intermediate nodes. They are
kept in the tree because the engine reads them, but the UI shows only a single
**Importância** tier (see §3).

- **`incidence`** — how frequently the subject appears in the target exams.
  Drives `importance` in the priority formula: `importance = incidence /
  NEUTRAL_INCIDENCE` (`NEUTRAL_INCIDENCE = 2.5`, in
  `src/engine/calculate-priority.ts`). Higher incidence ⇒ higher priority.
- **`weight`** (1–5) — how often the subject should be revisited (knowledge-decay
  speed). Indexes the review-interval tables (`TARGET_INTERVALS`, `MAX_INTERVALS`)
  and the mandatory-review threshold. Higher weight ⇒ shorter intervals ⇒ reviewed
  more often.

---

## 3. Tier → (weight, incidence)

The source spreadsheet grades each subject in one of four tiers; the importer
maps it as below. When adding subjects by hand, use the same mapping.

| Tier | ★ | `weight` | `incidence` |
|---|---|---|---|
| Maior Incidência | ★★★★ | 5 | 4 |
| Alta Incidência  | ★★★☆ | 4 | 3 |
| Baixa Incidência | ★★☆☆ | 3 | 2 |
| Menor Incidência | ★☆☆☆ | 2 | 1 |

`weight` 1 is reserved for future negligible subjects. The inverse of this table
lives in `src/lib/importance.ts` (`TIER_TO_SIGNALS`), which is the single source
consumed by the UI (both for rendering and for the custom-subject form).

---

## 4. Subject IDs (slugs)

IDs are **opaque and immutable once published** — review history (`review_log`,
`subject_progress`, `active_set`, `plan_item`) is keyed by `subject_id`, and the
publish pipeline rejects a subject that disappears or turns into an intermediate
node (`diffAgainstLiveSubjects`).

Scheme: `{area-prefix}-{...ancestor slugs}-{subject slug}`, where each slug is
the name ASCII-normalized (strip accents, lowercase, non-alphanumeric → `-`).
Great-area prefixes:

- `cm` — Clínica Médica
- `cc` — Clínica Cirúrgica
- `ped` — Pediatria
- `go` — Ginecologia e Obstetrícia
- `ps` — Preventiva & Social (5ª grande área, adicionada em 2026-12-11 a partir da referência do Qbank da Osler; o Guia de Incidência original só tinha 4 áreas, então os assuntos de Preventiva foram curados à mão com os temas de maior incidência das bancas)

```
cm-cardiologia-sindrome-coronariana-aguda
go-ginecologia-e-obstetricia-endocrina-contracepcao
```

Never renumber or re-slug an existing published subject. If a name is corrected
cosmetically, keep the original `id`.

---

## 5. Source spreadsheet format (for the importer)

`catalog/sources/guia-incidencia-residencia.xlsx`, sheet **Guia de Incidência**,
one subject per row:

| Column | Meaning |
|---|---|
| `ID` | Row id in the source (informational; unused by the importer) |
| `Grande Área` | Root node (one of the five grandes áreas above) |
| `Especialidade` | Level-2 node |
| `Subtema (Pai Imediato)` | Optional level-3 node; empty ⇒ subject sits directly under especialidade |
| `Assunto Pai` | Informational (duplicates Subtema or Especialidade); unused |
| `Assunto` | Subject name |
| `Importância` | Human tier label (informational; unused when `Nível` is set) |
| `Nível (1-4)` | Tier: 4 = Maior, 3 = Alta, 2 = Baixa, 1 = Menor |

Intermediate nodes are dedup'd by path — the same especialidade / subtema is
created once regardless of how many rows reference it. Duplicate assuntos with
the same path keep the **highest** `incidence`.

---

## 6. Adding content

### From the spreadsheet
1. Edit `catalog/sources/guia-incidencia-residencia.xlsx` (add rows, adjust
   tiers, correct names).
2. Regenerate:
   ```bash
   npx tsx scripts/import-incidence-xlsx.ts
   ```
   The script overwrites `catalog/tree.json` and self-validates.

### By hand
Edit `catalog/tree.json` directly, following §1–§4. Intermediate nodes carry no
metrics; subjects carry both.

### Then, always
```bash
npm run validate:catalog   # Zod + structural rules (also runs in CI)
```
Publishing a new immutable version to the database (`npm run publish:catalog`,
needs `DATABASE_URL`) is a deploy step — see [DEPLOY.md](../DEPLOY.md).

---

## 7. Guardrails

The importer fails loudly on: a row missing `Grande Área` / `Especialidade` /
`Assunto`, an invalid `Nível`, or a tree that ends up deeper than 4. The
validator additionally enforces unique IDs, resolvable parents, no cycles, and
the subject/intermediate metric invariants.
