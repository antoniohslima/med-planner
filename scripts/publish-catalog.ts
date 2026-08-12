/**
 * Loads `catalog/tree.json` into the database as a new catalog version.
 * Validates first (structure + continuity) via the catalog service, then
 * persists the version and its nodes.
 *
 * Requires DATABASE_URL. Run with: `npm run publish:catalog`
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { getDatabase } from '../src/db/client';
import { createCatalogRepository } from '../src/modules/catalog/catalog.repository';
import { createCatalogService } from '../src/modules/catalog/catalog.service';
import { parseCatalogTree } from '../src/modules/catalog/catalog.validator';

const TREE_PATH = path.resolve(process.cwd(), 'catalog/tree.json');

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to publish the catalog.');
  }

  const raw = await readFile(TREE_PATH, 'utf8');
  const fileHash = createHash('sha256').update(raw).digest('hex');
  const tree = parseCatalogTree(JSON.parse(raw));

  const service = createCatalogService(createCatalogRepository(getDatabase()));
  const version = await service.publishVersion(tree.nodes, fileHash);
  console.log(`✓ Published catalog version ${version} (${tree.nodes.length} nodes).`);
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('\n✗ Catalog publish failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
