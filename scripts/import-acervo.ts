import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { like, sql } from 'drizzle-orm';

import { getDatabase } from '../src/db/client';
import { question } from '../src/db/schema';
import {
  parseAcervoDataset,
  planImport,
} from '../src/modules/question-bank/acervo-import';
import { COMMENTED_ID_PREFIX } from '../src/modules/question-bank/commented-import';

import {
  loadCatalogNodes,
  refuseProductionDatabase,
  requireTestEnvironment,
  selectTestDatabase,
} from './lib/acervo-test-database';

const INSERT_CHUNK_SIZE = 500;

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const undo = args.includes('--undo');
const fileArg = args.find((arg) => arg.startsWith('--file='));
const datasetPath = path.resolve(
  fileArg ? fileArg.slice('--file='.length) : 'acervo/questoes.jsonl',
);

const testDatabaseUrl = selectTestDatabase();

async function main(): Promise<void> {
  if (apply || undo) requireTestEnvironment(testDatabaseUrl);
  else if (testDatabaseUrl) refuseProductionDatabase(testDatabaseUrl);

  if (undo) {
    const db = getDatabase();
    const removed = await db
      .delete(question)
      .where(
        sql`${question.id} like 'acervo:%'
          and ${question.id} not like ${`${COMMENTED_ID_PREFIX}%`}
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

  const nodes = await loadCatalogNodes(apply);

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

  const commented = await getDatabase()
    .select({ id: question.id })
    .from(question)
    .where(like(question.id, `${COMMENTED_ID_PREFIX}%`))
    .limit(1);
  if (commented.length > 0) {
    console.log(
      'Aviso: já existem questões comentadas neste banco. Questões antigas das mesmas provas que tenham sido ' +
        'removidas com --replace-legacy voltam agora; a próxima importação comentada vai pedir --replace-legacy de novo.',
    );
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
