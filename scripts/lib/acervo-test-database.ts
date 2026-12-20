import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { desc, eq } from 'drizzle-orm';

import { getDatabase } from '../../src/db/client';
import { catalogNode, catalogVersion } from '../../src/db/schema';
import type { CatalogNodeRef } from '../../src/modules/question-bank/acervo-import';

const PRODUCTION_ENV_FILES = ['.env', '.env.local', '.env.production', '.env.production.local'];

const knownProductionUrls: string[] = [];

function databaseUrlsFromEnvFiles(): string[] {
  return PRODUCTION_ENV_FILES.flatMap((file) => {
    try {
      return readFileSync(path.resolve(process.cwd(), file), 'utf8')
        .split('\n')
        .map((line) => /^\s*(?:export\s+)?DATABASE_URL\s*=\s*["']?([^"'\s]+)/.exec(line)?.[1])
        .filter((value): value is string => Boolean(value));
    } catch {
      return [];
    }
  });
}

export function databaseIdentity(url: string): string | null {
  try {
    const parsed = new URL(url);
    const port = parsed.port || '5432';
    return `${parsed.hostname.toLowerCase()}:${port}${parsed.pathname.replace(/\/+$/, '') || '/postgres'}`;
  } catch {
    return null;
  }
}

export function isKnownProductionDatabase(url: string, productionUrls: string[]): boolean {
  const target = databaseIdentity(url);
  if (target === null) return true;
  const targetHost = target.split(':')[0];
  return productionUrls.some((productionUrl) => {
    const production = databaseIdentity(productionUrl);
    if (production === null) return false;
    return production === target || production.split(':')[0] === targetHost;
  });
}

export function selectTestDatabase(): string | undefined {
  if (process.env.DATABASE_URL) knownProductionUrls.push(process.env.DATABASE_URL);
  knownProductionUrls.push(...databaseUrlsFromEnvFiles());
  const testDatabaseUrl = process.env.ACERVO_TEST_DATABASE_URL;
  if (testDatabaseUrl) {
    process.env.DATABASE_URL = testDatabaseUrl;
  } else {
    delete process.env.DATABASE_URL;
  }
  return testDatabaseUrl;
}

function describeDatabaseTarget(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.username}@${parsed.host}${parsed.pathname}`;
  } catch {
    return 'URL inválida';
  }
}

export function requireTestEnvironment(testDatabaseUrl: string | undefined): void {
  if (process.env.VERCEL || process.env.CI) {
    throw new Error('Trava de teste: a importação do acervo não roda na Vercel nem no CI.');
  }
  if (process.env.ACERVO_TESTE !== '1') {
    throw new Error(
      'Trava de teste: defina ACERVO_TESTE=1 para gravar. Sem a flag, rode só o dry-run.',
    );
  }
  if (!testDatabaseUrl) {
    throw new Error(
      'ACERVO_TEST_DATABASE_URL é obrigatória (banco de teste). DATABASE_URL é ignorada de propósito.',
    );
  }
  if (isKnownProductionDatabase(testDatabaseUrl, knownProductionUrls)) {
    throw new Error(
      'Trava de teste: ACERVO_TEST_DATABASE_URL aponta para o mesmo host do DATABASE_URL (produção) ou é inválida. Use um banco de teste separado.',
    );
  }
  console.log(`Banco alvo (teste): ${describeDatabaseTarget(testDatabaseUrl)}`);
}

export async function loadCatalogNodes(apply: boolean): Promise<CatalogNodeRef[]> {
  if (process.env.DATABASE_URL) {
    const db = getDatabase();
    const [latest] = await db
      .select()
      .from(catalogVersion)
      .orderBy(desc(catalogVersion.number))
      .limit(1);
    if (!latest) throw new Error('Nenhuma versão de catálogo publicada. Rode publish:catalog antes.');
    return db
      .select({ id: catalogNode.id, parentId: catalogNode.parentId, name: catalogNode.name })
      .from(catalogNode)
      .where(eq(catalogNode.catalogVersion, latest.number));
  }
  if (apply) throw new Error('ACERVO_TEST_DATABASE_URL é obrigatória para gravar (banco de teste).');
  const tree = JSON.parse(
    await readFile(path.resolve(process.cwd(), 'catalog/tree.json'), 'utf8'),
  ) as { nodes: { id: string; parent_id: string | null; name: string }[] };
  console.log('Dry-run sem ACERVO_TEST_DATABASE_URL: usando catalog/tree.json como referência da árvore.');
  return tree.nodes.map((node) => ({ id: node.id, parentId: node.parent_id, name: node.name }));
}
