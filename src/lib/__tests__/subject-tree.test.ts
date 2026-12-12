import { describe, expect, it } from 'vitest';

import {
  buildSubjectTree,
  collectSubjectIds,
  countForMode,
  type CatalogTreeNode,
} from '../subject-tree';

const catalog: CatalogTreeNode[] = [
  {
    id: 'cm',
    name: 'Clínica Médica',
    isSubject: false,
    children: [
      {
        id: 'cm-infecto',
        name: 'Infectologia',
        isSubject: false,
        children: [
          {
            id: 'meningite-adulto',
            name: 'Meningite bacteriana',
            isSubject: true,
            children: [],
          },
          { id: 'tb', name: 'Tuberculose', isSubject: true, children: [] },
        ],
      },
    ],
  },
  {
    id: 'ped',
    name: 'Pediatria',
    isSubject: false,
    children: [
      {
        id: 'ped-infecto',
        name: 'Infectologia pediátrica',
        isSubject: false,
        children: [
          {
            id: 'meningite-ped',
            name: 'Meningite pediátrica',
            isSubject: true,
            children: [],
          },
        ],
      },
    ],
  },
];

const counts = new Map([
  ['meningite-adulto', 40],
  ['tb', 0],
  ['meningite-ped', 30],
]);

describe('countForMode', () => {
  const availability = { totalQuestions: 70, newQuestions: 50, reviewQuestions: 20 };

  it('picks the count for the selection mode', () => {
    expect(countForMode(availability, 'new_and_review')).toBe(70);
    expect(countForMode(availability, 'new_only')).toBe(50);
    expect(countForMode(availability, 'review_only')).toBe(20);
    expect(countForMode(undefined, 'new_and_review')).toBe(0);
  });
});

describe('buildSubjectTree', () => {
  it('sums counts up through specialty and great area', () => {
    const tree = buildSubjectTree(catalog, counts, new Set(), {
      search: '',
      showEmptySubjects: false,
    });
    expect(tree[0].questionCount).toBe(40);
    expect(tree[0].children[0].questionCount).toBe(40);
    expect(tree[1].questionCount).toBe(30);
  });

  it('tracks selected questions per branch (40 + 30 = 70 in the block)', () => {
    const tree = buildSubjectTree(
      catalog,
      counts,
      new Set(['meningite-adulto', 'meningite-ped']),
      { search: '', showEmptySubjects: false },
    );
    const selectedTotal = tree.reduce(
      (sum, area) => sum + area.selectedQuestionCount,
      0,
    );
    expect(selectedTotal).toBe(70);
    expect(tree[0].selectedSubjectCount).toBe(1);
    expect(tree[1].selectedQuestionCount).toBe(30);
  });

  it('hides subjects without questions unless asked to show them', () => {
    const hidden = buildSubjectTree(catalog, counts, new Set(), {
      search: '',
      showEmptySubjects: false,
    });
    expect(hidden[0].children[0].children.map((node) => node.id)).toEqual([
      'meningite-adulto',
    ]);
    const shown = buildSubjectTree(catalog, counts, new Set(), {
      search: '',
      showEmptySubjects: true,
    });
    expect(shown[0].children[0].children.map((node) => node.id)).toEqual([
      'meningite-adulto',
      'tb',
    ]);
  });

  it('keeps a selected subject visible even when filters zero its count', () => {
    const tree = buildSubjectTree(catalog, counts, new Set(['tb']), {
      search: '',
      showEmptySubjects: false,
    });
    expect(tree[0].children[0].children.map((node) => node.id)).toContain('tb');
  });

  it('searches accent-insensitively across areas', () => {
    const tree = buildSubjectTree(catalog, counts, new Set(), {
      search: 'meningite',
      showEmptySubjects: false,
    });
    expect(tree.map((area) => area.id)).toEqual(['cm', 'ped']);
    expect(tree[0].children[0].children[0].id).toBe('meningite-adulto');
    expect(tree[1].children[0].children[0].id).toBe('meningite-ped');
  });
});

describe('collectSubjectIds', () => {
  it('collects descendant subjects for branch selection, skipping empty ones', () => {
    const tree = buildSubjectTree(catalog, counts, new Set(), {
      search: '',
      showEmptySubjects: true,
    });
    expect(collectSubjectIds(tree[0], true)).toEqual(['meningite-adulto']);
    expect(collectSubjectIds(tree[0], false)).toEqual([
      'meningite-adulto',
      'tb',
    ]);
  });
});
