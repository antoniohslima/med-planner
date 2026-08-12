/**
 * Opaque identity for a subject (a study topic at the deepest level of the
 * catalog tree). Modules pass `SubjectId` around instead of bare strings so a
 * subject id can never be silently swapped for some other text value (a user
 * id, a plan id, a name). It is a compile-time brand only — at runtime it is
 * the plain catalog-node id string.
 *
 * The engine (`src/engine/types.ts`) carries its own structurally-identical
 * `SubjectId` brand because it may not import anything from outside the pure
 * zone. Cross the boundary with `toEngineSubjectId` when building a Snapshot.
 */
declare const subjectIdBrand: unique symbol;

export type SubjectId = string & { readonly [subjectIdBrand]: true };

/** Wrap a catalog-node id string as a `SubjectId`. Rejects empty input. */
export function toSubjectId(value: string): SubjectId {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError('subject id must be a non-empty string');
  }
  return value as SubjectId;
}

/** Unwrap a `SubjectId` back to its plain string form (e.g. for a SQL column). */
export function subjectIdToString(id: SubjectId): string {
  return id;
}
