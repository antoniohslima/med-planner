/**
 * Development seed. Publishes the catalog from `catalog/tree.json` (if none is
 * live yet) and, when `SEED_USER_ID` is set, onboards that user and registers a
 * couple of reviews so the day plan has something to show.
 *
 * Requires DATABASE_URL. Run with: `npx tsx src/db/seed.ts`
 * `SEED_USER_ID` should be a real Supabase auth user id to be able to sign in.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import { getServices, openDay, registerBlock } from '@/modules/container';
import { parseCatalogTree } from '@/modules/catalog/catalog.validator';

async function ensureCatalog(): Promise<void> {
  const services = getServices();
  const current = await services.catalog.getCurrentVersion();
  if (current !== null) {
    console.log(`· Catalog already published (version ${current}).`);
    return;
  }
  const treePath = path.resolve(process.cwd(), 'catalog/tree.json');
  const raw = await readFile(treePath, 'utf8');
  const tree = parseCatalogTree(JSON.parse(raw));
  const version = await services.catalog.publishVersion(
    tree.nodes,
    createHash('sha256').update(raw).digest('hex'),
  );
  console.log(`✓ Published catalog version ${version}.`);
}

async function seedUser(userId: string): Promise<void> {
  const services = getServices();
  await services.onboarding.onboard(userId, `${userId}@seed.local`, {
    journeyStage: 'dedicated',
    dailyGoal: 30,
    focusAreas: ['ped-cardiologia'],
    timezone: 'America/Sao_Paulo',
  });
  console.log(`✓ Onboarded seed user ${userId}.`);

  const day = await openDay(userId);
  const firstTwo = day.plan.items.slice(0, 2);
  for (const item of firstTwo) {
    await registerBlock(userId, {
      subjectId: item.subjectId,
      correctCount: 4,
      idempotencyKey: randomUUID(),
    });
  }
  console.log(`✓ Registered ${firstTwo.length} review(s) for the seed user.`);
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to seed.');
  }
  await ensureCatalog();

  const seedUserId = process.env.SEED_USER_ID;
  if (seedUserId) {
    await seedUser(seedUserId);
  } else {
    console.log('· SEED_USER_ID not set — skipping user seed.');
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('\n✗ Seed failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
