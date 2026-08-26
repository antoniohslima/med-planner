import { describe, expect, it } from 'vitest';

import { customSubjectsToActive } from '../custom-subject.mapper';
import type { CustomSubjectRow } from '../custom-subject.repository';

function row(overrides: Partial<CustomSubjectRow> = {}): CustomSubjectRow {
  return {
    id: 'custom:abc',
    userId: 'u',
    name: 'My topic',
    parentId: 'im-cardio',
    weight: 4,
    incidence: 2.5,
    catalogVersion: 1,
    createdAt: new Date(),
    ...overrides,
  };
}

describe('customSubjectsToActive', () => {
  it('inherits the parent ancestor chain (parent first, then grandparents)', () => {
    const ancestors = new Map<string, string[]>([['im-cardio', ['im']]]);
    const [subject] = customSubjectsToActive([row()], ancestors);

    expect(subject.subjectId).toBe('custom:abc');
    expect(subject.weight).toBe(4);
    expect(subject.incidence).toBe(2.5);
    expect(subject.ancestorIds).toEqual(['im-cardio', 'im']);
    expect(subject.level).toBe(2);
  });

  it('keeps the subject as orphan when the parent is missing from the current catalog', () => {
    const [subject] = customSubjectsToActive([row({ parentId: 'gone' })], new Map());
    expect(subject.ancestorIds).toEqual([]);
    expect(subject.level).toBe(0);
  });
});
