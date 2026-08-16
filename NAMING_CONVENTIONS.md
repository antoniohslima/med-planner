# Naming Conventions

## Core Principle

Every name must be understandable by a developer who has NOT read the
architecture document. No abbreviations for domain concepts. No single-letter
variable names. Name things by WHAT they represent, not HOW they're implemented.

## Domain Glossary

| Concept | Name in code | NEVER use |
|---|---|---|
| A study topic at the deepest level of the tree (the atomic unit that gets reviewed) | `subject` | `leaf`, `node`, `item`, `topic` |
| The unique, immutable identifier of a subject | `subject_id` / `SubjectId` | `leaf_id`, `node_id` |
| How frequently a subject shows up in the target exams — drives `importance` | `incidence` | `frequency`, `weight` |
| How often a subject should be revisited (knowledge-decay speed); indexes the review-interval tables, 1-5 | `weight` | `priority`, `difficulty`, `incidence` |
| A group of 5 questions on one subject | `block` | `batch`, `set`, `round` |
| The logical day (03:00 to 03:00) | `logical_day` / `LogicalDay` | `day`, `date` (alone) |
| The subjects currently in a user's rotation | `active_set` | `rotation`, `pool` |
| A single block review entry (append-only truth) | `review` (table: `review_log`) | `record`, `entry`, `log` |
| Derived/cached performance data per subject | `subject_progress` | `subject_state`, `stats` |
| The materialized daily study plan | `day_plan` | `plan`, `schedule` |
| Each subject assigned in a day plan | `plan_item` | `task`, `assignment` |
| Daily accounting of streak maintenance | `day_ledger` | `day_log`, `day_record` |

## Priority Factors

The priority formula is: `priority = importance × deficit × urgency × focusBoost`

| Factor | Full name | What it measures | NEVER use |
|---|---|---|---|
| How critical the subject is (from its exam incidence) | `importance` | Normalized subject incidence (incidence ÷ NEUTRAL_INCIDENCE) | `I`, `imp`, `weight_factor` |
| How poorly the student is performing | `deficit` | 1 − effectiveAccuracy | `D`, `def`, `gap` |
| How overdue the subject is for review | `urgency` | daysSinceReview ÷ targetInterval | `T`, `time`, `overdue` |
| Multiplier for subjects in focus areas | `focusBoost` | 1.5 if in focus, 1.0 otherwise | `F`, `focus`, `boost` |

## Accuracy Calculations

| Concept | Name in code | NEVER use |
|---|---|---|
| Bayesian-adjusted accuracy | `effectiveAccuracy` | `shrunk_accuracy`, `adjusted` |
| Correct answers in the recent window | `recentCorrect` | `hits`, `window_hits` |
| Total questions in the recent window | `recentAttempted` | `window_total`, `total` |

## File Naming

- Files use kebab-case: `calculate-priority.ts`, `subject-progress.service.ts`
- Types/interfaces use PascalCase: `SubjectSnapshot`, `GeneratedPlan`
- Variables/functions use camelCase: `calculatePriority`, `effectiveAccuracy`
- DB columns use snake_case: `subject_id`, `days_since_review`
- Constants use SCREAMING_SNAKE_CASE: `MAX_FREEZE_STOCK`, `DAY_CUTOFF_HOUR`
