import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { desc, eq } from 'drizzle-orm';

import { getDatabase } from '../../src/db/client';
import { catalogNode, catalogVersion } from '../../src/db/schema';
import type { CatalogNodeRef } from '../../src/modules/question-bank/acervo-import';

export function selectTestDatabase(): string | undefined {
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
