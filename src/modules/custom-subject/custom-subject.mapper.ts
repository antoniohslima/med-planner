import type { ActiveSubject } from '@/modules/catalog/catalog.service';

import type { CustomSubjectRow } from './custom-subject.repository';

/**
 * Turn a user's custom subject rows into `ActiveSubject`s the planning engine
 * can consume. Ancestors are resolved via a catalog-wide ancestor map: a
 * custom subject inherits its parent area's ancestor chain plus the parent
 * itself. If the parent is missing from the current catalog version (a stale
 * `parent_id` after a catalog re-publish), the subject is returned with an
 * empty ancestor chain so it still shows up — just ungrouped.
 */
export function customSubjectsToActive(
  rows: CustomSubjectRow[],
  ancestorMap: Map<string, string[]>,
): ActiveSubject[] {
  return rows.map((row) => {
    const parentAncestors = ancestorMap.get(row.parentId);
    const ancestorIds = parentAncestors ? [row.parentId, ...parentAncestors] : [];
    return {
      subjectId: row.id,
      name: row.name,
      weight: row.weight,
      incidence: row.incidence,
      level: ancestorIds.length,
      ancestorIds,
    };
  });
}
