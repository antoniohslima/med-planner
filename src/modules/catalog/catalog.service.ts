import type { CatalogNodeRow, CatalogRepository } from './catalog.repository';
import {
  diffAgainstLiveSubjects,
  validateCatalogNodes,
  type CatalogNodeInput,
} from './catalog.validator';

/** A node in the nested tree returned to clients. */
export interface CatalogTreeNode {
  id: string;
  name: string;
  level: number;
  weight: number | null;
  incidence: number | null;
  isSubject: boolean;
  children: CatalogTreeNode[];
}

/** A subject (leaf) with the fields the day-plan snapshot needs. */
export interface ActiveSubject {
  subjectId: string;
  name: string;
  weight: number;
  incidence: number;
  level: number;
  /** Ids of every ancestor node (area/subarea), used to resolve focus areas. */
  ancestorIds: string[];
}

export interface CatalogService {
  getCurrentVersion(): Promise<number | null>;
  getCatalogTree(): Promise<{ version: number | null; nodes: CatalogTreeNode[] }>;
  getActiveSubjects(catalogVersion: number): Promise<ActiveSubject[]>;
  /** id → display name for every node in a version (subjects and areas). */
  getNodeLabels(catalogVersion: number): Promise<Map<string, string>>;
  /** Ancestor chain (parent first, then grandparent, …) for every node id. */
  getAncestorMap(catalogVersion: number): Promise<Map<string, string[]>>;
  /** Ids of intermediate nodes (areas / subareas — never leaves). */
  getIntermediateIds(catalogVersion: number): Promise<Set<string>>;
  publishVersion(nodes: CatalogNodeInput[], fileHash: string): Promise<number>;
}

/** Ancestor ids for every node, walking parent links to the root. */
function ancestorMap(rows: Pick<CatalogNodeRow, 'id' | 'parentId'>[]): Map<string, string[]> {
  const parentOf = new Map<string, string | null>(rows.map((row) => [row.id, row.parentId]));
  const cache = new Map<string, string[]>();
  const walk = (id: string): string[] => {
    if (cache.has(id)) return cache.get(id)!;
    const parent = parentOf.get(id) ?? null;
    const ancestors = parent === null ? [] : [parent, ...walk(parent)];
    cache.set(id, ancestors);
    return ancestors;
  };
  for (const row of rows) walk(row.id);
  return cache;
}

/** Ids referenced as a parent are intermediate nodes; the rest are subjects. */
function subjectIdsOf(rows: Pick<CatalogNodeRow, 'id' | 'parentId'>[]): Set<string> {
  const parentIds = new Set<string>();
  for (const row of rows) {
    if (row.parentId !== null) parentIds.add(row.parentId);
  }
  return new Set(rows.filter((row) => !parentIds.has(row.id)).map((row) => row.id));
}

function buildTree(rows: CatalogNodeRow[]): CatalogTreeNode[] {
  const subjects = subjectIdsOf(rows);
  const byId = new Map<string, CatalogTreeNode>();
  for (const row of rows) {
    byId.set(row.id, {
      id: row.id,
      name: row.name,
      level: row.level,
      weight: row.weight,
      incidence: row.incidence,
      isSubject: subjects.has(row.id),
      children: [],
    });
  }

  const roots: CatalogTreeNode[] = [];
  for (const row of rows) {
    const node = byId.get(row.id)!;
    if (row.parentId === null) {
      roots.push(node);
    } else {
      byId.get(row.parentId)?.children.push(node);
    }
  }

  const sortByName = (nodes: CatalogTreeNode[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name));
    nodes.forEach((node) => sortByName(node.children));
  };
  sortByName(roots);
  return roots;
}

export function createCatalogService(repository: CatalogRepository): CatalogService {
  return {
    getCurrentVersion() {
      return repository.getCurrentVersion();
    },

    async getCatalogTree() {
      const version = await repository.getCurrentVersion();
      if (version === null) return { version: null, nodes: [] };
      const rows = await repository.getNodes(version);
      return { version, nodes: buildTree(rows) };
    },

    async getActiveSubjects(catalogVersion) {
      const rows = await repository.getNodes(catalogVersion);
      const subjects = subjectIdsOf(rows);
      const ancestors = ancestorMap(rows);
      return rows
        .filter((row) => subjects.has(row.id) && !row.archived)
        .map((row) => ({
          subjectId: row.id,
          name: row.name,
          weight: row.weight ?? 3,
          incidence: row.incidence ?? 0,
          level: row.level,
          ancestorIds: ancestors.get(row.id) ?? [],
        }));
    },

    async getNodeLabels(catalogVersion) {
      const rows = await repository.getNodes(catalogVersion);
      return new Map(rows.map((row) => [row.id, row.name]));
    },

    async getAncestorMap(catalogVersion) {
      const rows = await repository.getNodes(catalogVersion);
      return ancestorMap(rows);
    },

    async getIntermediateIds(catalogVersion) {
      const rows = await repository.getNodes(catalogVersion);
      const subjects = subjectIdsOf(rows);
      return new Set(rows.filter((row) => !subjects.has(row.id)).map((row) => row.id));
    },

    async publishVersion(nodes, fileHash) {
      const validated = validateCatalogNodes(nodes);

      // Continuity guard against the live version (split/merge/removal).
      const currentVersion = await repository.getCurrentVersion();
      if (currentVersion !== null) {
        const liveRows = await repository.getNodes(currentVersion);
        const liveSubjects = subjectIdsOf(liveRows);
        const nextSubjects = validated.filter((node) => node.isSubject).map((node) => node.id);
        const continuityErrors = diffAgainstLiveSubjects(nextSubjects, liveSubjects);
        if (continuityErrors.length > 0) {
          throw new Error(`Catalog continuity check failed:\n- ${continuityErrors.join('\n- ')}`);
        }
      }

      const version = await repository.createVersion(fileHash);
      await repository.insertNodes(
        validated.map((node) => ({
          id: node.id,
          parentId: node.parent_id,
          name: node.name,
          level: node.level,
          weight: node.weight ?? null,
          incidence: node.incidence ?? null,
          archived: false,
          catalogVersion: version,
        })),
      );
      return version;
    },
  };
}
