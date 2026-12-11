/**
 * Development seed. Publishes the catalog from `catalog/tree.json` (if none is
 * live yet) and, when `SEED_EMAIL` + `SEED_PASSWORD` are set, creates that
 * account via `auth.register`, onboards it, and registers a couple of reviews so
 * the day plan has something to show. Sign in later with the same credentials.
 *
 * Requires DATABASE_URL. Run with: `npx tsx src/db/seed.ts`
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import { getServices, openDay, registerBlock } from '@/modules/container';
import { EmailTakenError } from '@/modules/auth/auth.service';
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

async function seedUser(email: string, password: string): Promise<void> {
  const services = getServices();

  let userId: string;
  try {
    const { user } = await services.auth.register({ email, password });
    userId = user.id;
  } catch (error) {
    if (error instanceof EmailTakenError) {
      console.log(`· Account ${email} already exists — skipping user seed.`);
      return;
    }
    throw error;
  }

  await services.onboarding.onboard(userId, email, {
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
  const questionFilters = await getServices().questionBank.getFilters();
  console.log(
    `✓ Question bank ready (${questionFilters.totalQuestions} questions, ${questionFilters.exampleQuestions} examples).`,
  );

  const seedEmail = process.env.SEED_EMAIL;
  const seedPassword = process.env.SEED_PASSWORD;
  if (seedEmail && seedPassword) {
    await seedUser(seedEmail, seedPassword);
  } else {
    console.log('· Set SEED_EMAIL and SEED_PASSWORD to seed a user.');
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('\n✗ Seed failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
