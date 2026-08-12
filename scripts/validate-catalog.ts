/**
 * CI catalog gate. Reads `catalog/tree.json`, validates it structurally, and —
 * when a database is reachable — checks continuity against the live version.
 * Exits non-zero on any problem so it can guard `catalog/**` changes in CI.
 *
 * Run with: `npm run validate:catalog`
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  CatalogValidationError,
  diffAgainstLiveSubjects,
  parseCatalogTree,
  validateCatalogNodes,
} from '../src/modules/catalog/catalog.validator';

const TREE_PATH = path.resolve(process.cwd(), 'catalog/tree.json');

async function main(): Promise<void> {
  const raw = await readFile(TREE_PATH, 'utf8');
  const tree = parseCatalogTree(JSON.parse(raw));
  const validated = validateCatalogNodes(tree.nodes);
  const subjectCount = validated.filter((node) => node.isSubject).length;
  console.log(`✓ tree.json is structurally valid (${validated.length} nodes, ${subjectCount} subjects)`);

  // Live continuity check is best-effort: only runs when a DB is configured.
  if (!process.env.DATABASE_URL) {
    console.log('· DATABASE_URL not set — skipping live continuity check.');
    return;
  }

  const { getDatabase } = await import('../src/db/client');
  const { createCatalogRepository } = await import('../src/modules/catalog/catalog.repository');
  const repository = createCatalogRepository(getDatabase());
  const currentVersion = await repository.getCurrentVersion();
  if (currentVersion === null) {
    console.log('· No published catalog version yet — nothing to compare against.');
    return;
  }

  const liveRows = await repository.getNodes(currentVersion);
  const parentIds = new Set(liveRows.map((r) => r.parentId).filter((id): id is string => id !== null));
  const liveSubjects = liveRows.filter((r) => !parentIds.has(r.id)).map((r) => r.id);
  const nextSubjects = validated.filter((node) => node.isSubject).map((node) => node.id);

  const continuityErrors = diffAgainstLiveSubjects(nextSubjects, liveSubjects);
  if (continuityErrors.length > 0) {
    throw new CatalogValidationError(continuityErrors);
  }
  console.log(`✓ continuity check passed against live version ${currentVersion}`);
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    if (error instanceof CatalogValidationError) {
      console.error(`\n✗ ${error.message}`);
    } else {
      console.error('\n✗ Catalog validation crashed:', error);
    }
    process.exit(1);
  });
