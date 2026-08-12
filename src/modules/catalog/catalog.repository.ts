import { desc, eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { catalogNode, catalogVersion } from '@/db/schema';

/** A catalog node as it lives in the database (incidence coerced to a number). */
export interface CatalogNodeRow {
  id: string;
  parentId: string | null;
  name: string;
  level: number;
  weight: number | null;
  incidence: number | null;
  archived: boolean;
  catalogVersion: number;
}

export interface CatalogRepository {
  /** Highest published catalog version number, or null when none exists yet. */
  getCurrentVersion(): Promise<number | null>;
  /** All nodes belonging to a given catalog version. */
  getNodes(version: number): Promise<CatalogNodeRow[]>;
  /** Create a new catalog version row and return its number. */
  createVersion(fileHash: string): Promise<number>;
  /** Bulk-insert nodes for a version. */
  insertNodes(rows: CatalogNodeRow[]): Promise<void>;
}

export function createCatalogRepository(exec: Executor): CatalogRepository {
  return {
    async getCurrentVersion() {
      const rows = await exec
        .select({ number: catalogVersion.number })
        .from(catalogVersion)
        .orderBy(desc(catalogVersion.number))
        .limit(1);
      return rows[0]?.number ?? null;
    },

    async getNodes(version) {
      const rows = await exec
        .select()
        .from(catalogNode)
        .where(eq(catalogNode.catalogVersion, version));

      return rows.map((row) => ({
        id: row.id,
        parentId: row.parentId,
        name: row.name ?? row.id,
        level: row.level ?? 1,
        weight: row.weight,
        // numeric columns come back as strings from postgres-js.
        incidence: row.incidence === null ? null : Number(row.incidence),
        archived: row.archived,
        catalogVersion: row.catalogVersion,
      }));
    },

    async createVersion(fileHash) {
      const inserted = await exec
        .insert(catalogVersion)
        .values({ publishedAt: new Date(), fileHash })
        .returning({ number: catalogVersion.number });
      return inserted[0].number;
    },

    async insertNodes(rows) {
      if (rows.length === 0) return;
      await exec.insert(catalogNode).values(
        rows.map((row) => ({
          id: row.id,
          parentId: row.parentId,
          name: row.name,
          level: row.level,
          weight: row.weight,
          incidence: row.incidence === null ? null : String(row.incidence),
          archived: row.archived,
          catalogVersion: row.catalogVersion,
        })),
      );
    },
  };
}
