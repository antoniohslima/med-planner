import { z } from 'zod';

/**
 * Catalog validation — pure, dependency-free rules shared by the CI validation
 * script and the publish service. No I/O here: callers read `tree.json` or the
 * live database and hand the parsed nodes in.
 *
 * Vocabulary (see NAMING_CONVENTIONS.md):
 * - a **subject** is a leaf node (no children): the atomic unit that gets
 *   reviewed. It must carry a `weight` (1-5) and an `incidence`.
 * - an **intermediate node** groups subjects and must NOT carry a weight.
 */

/** Maximum tree depth: root (level 1) down to a subject at most at level 4. */
export const MAX_DEPTH = 4;

export const catalogNodeSchema = z
  .object({
    id: z.string().min(1),
    parent_id: z.string().min(1).nullable(),
    name: z.string().min(1),
    weight: z.number().int().min(1).max(5).optional(),
    incidence: z.number().min(0).optional(),
  })
  .strict();

export const catalogTreeSchema = z
  .object({
    // Optional editor hint pointing at tree.schema.json; ignored by validation.
    $schema: z.string().optional(),
    catalog_version: z.number().int().min(0),
    nodes: z.array(catalogNodeSchema),
  })
  .strict();

export type CatalogNodeInput = z.infer<typeof catalogNodeSchema>;
export type CatalogTreeInput = z.infer<typeof catalogTreeSchema>;

/** A node enriched with its computed depth and whether it is a subject (leaf). */
export type ValidatedCatalogNode = CatalogNodeInput & {
  level: number;
  isSubject: boolean;
};

export class CatalogValidationError extends Error {
  readonly errors: string[];

  constructor(errors: string[]) {
    super(`Catalog validation failed:\n- ${errors.join('\n- ')}`);
    this.name = 'CatalogValidationError';
    this.errors = errors;
  }
}

/** Parse an unknown value (e.g. `tree.json`) into a typed tree, or throw. */
export function parseCatalogTree(raw: unknown): CatalogTreeInput {
  const result = catalogTreeSchema.safeParse(raw);
  if (!result.success) {
    const errors = result.error.issues.map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    });
    throw new CatalogValidationError(errors);
  }
  return result.data;
}

/**
 * Structural validation over an already-parsed node list. Enforces:
 * unique ids, resolvable parents, acyclic parent chains, depth <= MAX_DEPTH,
 * subjects (leaves) with weight 1-5 + incidence, and intermediate nodes with no
 * weight/incidence.
 *
 * @returns every node enriched with `level` and `isSubject`.
 * @throws  CatalogValidationError with the full list of problems.
 */
export function validateCatalogNodes(
  nodes: CatalogNodeInput[],
): ValidatedCatalogNode[] {
  const errors: string[] = [];

  // 1. Unique ids.
  const byId = new Map<string, CatalogNodeInput>();
  for (const node of nodes) {
    if (byId.has(node.id)) {
      errors.push(`duplicate id "${node.id}"`);
      continue;
    }
    byId.set(node.id, node);
  }

  // 2. Parent references resolve (null = root).
  for (const node of nodes) {
    if (node.parent_id !== null && !byId.has(node.parent_id)) {
      errors.push(`node "${node.id}" references missing parent "${node.parent_id}"`);
    }
  }

  // 3. Which ids are referenced as a parent → those are intermediate nodes.
  const parentIds = new Set<string>();
  for (const node of nodes) {
    if (node.parent_id !== null) parentIds.add(node.parent_id);
  }
  const isSubject = (node: CatalogNodeInput) => !parentIds.has(node.id);

  // 4. Depth via the parent chain, detecting cycles along the way.
  const levelOf = new Map<string, number>();
  const computeLevel = (node: CatalogNodeInput): number | null => {
    const seen = new Set<string>();
    let current: CatalogNodeInput | undefined = node;
    let depth = 0;
    while (current) {
      if (seen.has(current.id)) {
        errors.push(`cycle detected at node "${node.id}"`);
        return null;
      }
      seen.add(current.id);
      depth += 1;
      if (current.parent_id === null) return depth;
      current = byId.get(current.parent_id);
    }
    return depth; // parent missing (already reported in step 2)
  };
  for (const node of nodes) {
    const level = computeLevel(node);
    if (level !== null) {
      levelOf.set(node.id, level);
      if (level > MAX_DEPTH) {
        errors.push(`node "${node.id}" is at depth ${level}, exceeding MAX_DEPTH ${MAX_DEPTH}`);
      }
    }
  }

  // 5. Subject vs. intermediate invariants.
  for (const node of nodes) {
    if (isSubject(node)) {
      if (node.weight === undefined) {
        errors.push(`subject "${node.id}" is missing a weight (1-5)`);
      }
      if (node.incidence === undefined) {
        errors.push(`subject "${node.id}" is missing an incidence`);
      }
    } else {
      if (node.weight !== undefined) {
        errors.push(`intermediate node "${node.id}" must not carry a weight`);
      }
      if (node.incidence !== undefined) {
        errors.push(`intermediate node "${node.id}" must not carry an incidence`);
      }
    }
  }

  if (errors.length > 0) {
    throw new CatalogValidationError(errors);
  }

  return nodes.map((node) => ({
    ...node,
    level: levelOf.get(node.id)!,
    isSubject: isSubject(node),
  }));
}

/**
 * Guard against catalog edits that would break historical continuity. A
 * published subject id must remain a subject: it may not disappear or become an
 * intermediate node (a "split"/"merge"), because review history is keyed by
 * subject id. New subjects are always allowed.
 *
 * @param nextSubjectIds ids that are subjects in the candidate tree.
 * @param liveSubjectIds ids that are subjects in the currently published version.
 * @returns error messages (empty when the change is safe).
 */
export function diffAgainstLiveSubjects(
  nextSubjectIds: Iterable<string>,
  liveSubjectIds: Iterable<string>,
): string[] {
  const next = new Set(nextSubjectIds);
  const errors: string[] = [];
  for (const liveId of liveSubjectIds) {
    if (!next.has(liveId)) {
      errors.push(
        `subject "${liveId}" from the live catalog is no longer a subject (split/merge or removal is not allowed)`,
      );
    }
  }
  return errors;
}
