import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { desc, eq, sql } from 'drizzle-orm';

import { getDatabase } from '../src/db/client';
import { catalogNode, catalogVersion, question } from '../src/db/schema';
import {
  parseAcervoDataset,
  planImport,
} from '../src/modules/question-bank/acervo-import';

const INSERT_CHUNK_SIZE = 500;

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const undo = args.includes('--undo');
const fileArg = args.find((arg) => arg.startsWith('--file='));
const datasetPath = path.resolve(
  fileArg ? fileArg.slice('--file='.length) : 'acervo/questoes.jsonl',
);

const testDatabaseUrl = process.env.ACERVO_TEST_DATABASE_URL;
if (testDatabaseUrl) {
  process.env.DATABASE_URL = testDatabaseUrl;
} else {
  delete process.env.DATABASE_URL;
}

function describeDatabaseTarget(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.username}@${parsed.host}${parsed.pathname}`;
  } catch {
    return 'URL inválida';
  }
}

function requireTestEnvironment(): void {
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

async function main(): Promise<void> {
  if (apply || undo) requireTestEnvironment();

  if (undo) {
    const db = getDatabase();
    const removed = await db
      .delete(question)
      .where(
        sql`${question.id} like 'acervo:%'
          and not exists (select 1 from question_attempt where question_attempt.question_id = ${question.id})
          and not exists (select 1 from question_session_item where question_session_item.question_id = ${question.id})
          and not exists (select 1 from question_note where question_note.question_id = ${question.id})
          and not exists (select 1 from question_highlight where question_highlight.question_id = ${question.id})`,
      )
      .returning({ id: question.id });
    console.log(`Desfeito: ${removed.length} questões do acervo removidas (sem tentativas, sessões, notas ou marcações).`);
    return;
  }

  const raw = await readFile(datasetPath, 'utf8');
  const questions = parseAcervoDataset(raw);

  let nodes: { id: string; parentId: string | null; name: string | null }[];
  if (process.env.DATABASE_URL) {
    const db = getDatabase();
    const [latest] = await db
      .select()
      .from(catalogVersion)
      .orderBy(desc(catalogVersion.number))
      .limit(1);
    if (!latest) throw new Error('Nenhuma versão de catálogo publicada. Rode publish:catalog antes.');
    nodes = await db
      .select({ id: catalogNode.id, parentId: catalogNode.parentId, name: catalogNode.name })
      .from(catalogNode)
      .where(eq(catalogNode.catalogVersion, latest.number));
  } else if (!apply) {
    const tree = JSON.parse(
      await readFile(path.resolve(process.cwd(), 'catalog/tree.json'), 'utf8'),
    ) as { nodes: { id: string; parent_id: string | null; name: string }[] };
    nodes = tree.nodes.map((node) => ({
      id: node.id,
      parentId: node.parent_id,
      name: node.name,
    }));
    console.log('Dry-run sem ACERVO_TEST_DATABASE_URL: usando catalog/tree.json como referência da árvore.');
  } else {
    throw new Error('ACERVO_TEST_DATABASE_URL é obrigatória para gravar (banco de teste).');
  }

  const plan = planImport(questions, nodes);
  console.log(`Dataset: ${plan.total} questões | prontas: ${plan.rows.length} | inválidas: ${plan.invalid}`);
  console.log('Por processo/ano:', plan.byProcessYear);
  console.log('Vínculo com a árvore:', plan.byMatchKind);
  console.log(`Anuladas: ${plan.annulled} | ocultas por imagem (problematic): ${plan.hiddenByImage}`);
  console.log('Contagens por grande área:', plan.treeCounts);
  if (plan.unlinked.length > 0) {
    console.log(
      `Sem vínculo (${plan.unlinked.length}) — fora da importação até o catálogo cobrir o caminho. Exemplos:`,
      plan.unlinked.slice(0, 5),
    );
  }

  if (!apply) {
    console.log('Dry-run: nada gravado. Para gravar em teste: ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:acervo -- --apply');
    return;
  }

  const inserted = await getDatabase().transaction(async (transaction) => {
    let insertedCount = 0;
    for (let offset = 0; offset < plan.rows.length; offset += INSERT_CHUNK_SIZE) {
      const rowsChunk = plan.rows.slice(offset, offset + INSERT_CHUNK_SIZE);
      const result = await transaction
        .insert(question)
        .values(rowsChunk)
        .onConflictDoNothing({ target: question.id })
        .returning({ id: question.id });
      insertedCount += result.length;
    }
    return insertedCount;
  });
  console.log(
    `Importadas ${inserted} novas; ${plan.rows.length - inserted} já existiam (idempotente).`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('Importação do acervo falhou:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
