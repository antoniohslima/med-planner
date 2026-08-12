import { describe, expect, it } from 'vitest';

import {
  CatalogValidationError,
  diffAgainstLiveSubjects,
  parseCatalogTree,
  validateCatalogNodes,
  type CatalogNodeInput,
} from '../catalog.validator';

function validTree(): CatalogNodeInput[] {
  return [
    { id: 'im', parent_id: null, name: 'Internal Medicine' },
    { id: 'im-cardio', parent_id: 'im', name: 'Cardiology' },
    { id: 'im-cardio-af', parent_id: 'im-cardio', name: 'Atrial fibrillation', weight: 4, incidence: 3.2 },
    { id: 'im-cardio-hf', parent_id: 'im-cardio', name: 'Heart failure', weight: 5, incidence: 4.1 },
  ];
}

describe('validateCatalogNodes', () => {
  it('accepts a well-formed tree and reports levels + subjects', () => {
    const result = validateCatalogNodes(validTree());
    const byId = new Map(result.map((node) => [node.id, node]));

    expect(byId.get('im')?.level).toBe(1);
    expect(byId.get('im-cardio')?.level).toBe(2);
    expect(byId.get('im-cardio-af')?.level).toBe(3);

    expect(byId.get('im')?.isSubject).toBe(false);
    expect(byId.get('im-cardio')?.isSubject).toBe(false);
    expect(byId.get('im-cardio-af')?.isSubject).toBe(true);
  });

  it('rejects a tree deeper than MAX_DEPTH', () => {
    const nodes: CatalogNodeInput[] = [
      { id: 'l1', parent_id: null, name: 'L1' },
      { id: 'l2', parent_id: 'l1', name: 'L2' },
      { id: 'l3', parent_id: 'l2', name: 'L3' },
      { id: 'l4', parent_id: 'l3', name: 'L4' },
      { id: 'l5', parent_id: 'l4', name: 'L5', weight: 3, incidence: 1 },
    ];
    expect(() => validateCatalogNodes(nodes)).toThrowError(/exceeding MAX_DEPTH/);
  });

  it('rejects a subject missing its weight', () => {
    const nodes = validTree();
    delete nodes[2].weight;
    expect(() => validateCatalogNodes(nodes)).toThrowError(/missing a weight/);
  });

  it('rejects a subject missing its incidence', () => {
    const nodes = validTree();
    delete nodes[2].incidence;
    expect(() => validateCatalogNodes(nodes)).toThrowError(/missing an incidence/);
  });

  it('rejects an intermediate node carrying a weight', () => {
    const nodes = validTree();
    nodes[1].weight = 3; // im-cardio has children
    expect(() => validateCatalogNodes(nodes)).toThrowError(/must not carry a weight/);
  });

  it('rejects duplicate ids', () => {
    const nodes = validTree();
    nodes.push({ id: 'im-cardio-af', parent_id: 'im-cardio', name: 'Dup', weight: 2, incidence: 1 });
    expect(() => validateCatalogNodes(nodes)).toThrowError(/duplicate id/);
  });

  it('rejects a missing parent reference', () => {
    const nodes = validTree();
    nodes[1].parent_id = 'does-not-exist';
    expect(() => validateCatalogNodes(nodes)).toThrowError(/missing parent/);
  });

  it('detects a cycle in the parent chain', () => {
    const nodes: CatalogNodeInput[] = [
      { id: 'a', parent_id: 'b', name: 'A' },
      { id: 'b', parent_id: 'a', name: 'B' },
    ];
    expect(() => validateCatalogNodes(nodes)).toThrowError(CatalogValidationError);
  });

  it('collects multiple errors at once', () => {
    const nodes: CatalogNodeInput[] = [
      { id: 'im', parent_id: null, name: 'IM' },
      { id: 'leaf', parent_id: 'im', name: 'Leaf' }, // missing weight + incidence
    ];
    try {
      validateCatalogNodes(nodes);
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(CatalogValidationError);
      expect((error as CatalogValidationError).errors.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('parseCatalogTree', () => {
  it('parses a valid tree document', () => {
    const tree = parseCatalogTree({ catalog_version: 1, nodes: validTree() });
    expect(tree.nodes).toHaveLength(4);
  });

  it('rejects an out-of-range weight before structural checks', () => {
    expect(() =>
      parseCatalogTree({
        catalog_version: 1,
        nodes: [{ id: 'x', parent_id: null, name: 'X', weight: 9, incidence: 1 }],
      }),
    ).toThrowError(CatalogValidationError);
  });
});

describe('diffAgainstLiveSubjects', () => {
  it('allows adding new subjects', () => {
    const errors = diffAgainstLiveSubjects(['a', 'b', 'c'], ['a', 'b']);
    expect(errors).toEqual([]);
  });

  it('flags a live subject that disappeared (split/merge/removal)', () => {
    const errors = diffAgainstLiveSubjects(['a'], ['a', 'b']);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/"b"/);
  });
});
