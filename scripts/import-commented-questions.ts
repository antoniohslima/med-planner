import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { sql } from 'drizzle-orm';

import { getDatabase } from '../src/db/client';
import { question } from '../src/db/schema';
import {
  COMMENTED_ID_PREFIX,
  parseCommentedDataset,
  parseExamBoards,
  parseSubjectLinks,
  planCommentedImport,
} from '../src/modules/question-bank/commented-import';

import {
  loadCatalogNodes,
  requireTestEnvironment,
  selectTestDatabase,
} from './lib/acervo-test-database';

const INSERT_CHUNK_SIZE = 200;
const DEFAULT_SUBJECT_LINKS = 'catalog/sources/commented-questions-subjects.json';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const undo = args.includes('--undo');

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return args.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

const datasetPath = argument('file');
const controlPath = argument('control');
const subjectLinksPath = path.resolve(argument('links') ?? DEFAULT_SUBJECT_LINKS);

const testDatabaseUrl = selectTestDatabase();

async function main(): Promise<void> {
  if (apply || undo) requireTestEnvironment(testDatabaseUrl);

  if (undo) {
    const removed = await getDatabase()
      .delete(question)
      .where(
        sql`${question.id} like ${`${COMMENTED_ID_PREFIX}%`}
          and not exists (select 1 from question_attempt where question_attempt.question_id = ${question.id})
          and not exists (select 1 from question_session_item where question_session_item.question_id = ${question.id})
          and not exists (select 1 from question_note where question_note.question_id = ${question.id})
          and not exists (select 1 from question_highlight where question_highlight.question_id = ${question.id})`,
      )
      .returning({ id: question.id });
    console.log(
      `Desfeito: ${removed.length} questões comentadas removidas (sem tentativas, sessões, notas ou marcações).`,
    );
    return;
  }

  if (!datasetPath) {
    throw new Error('Informe o CSV: --file=/caminho/banco_geral.csv');
  }
  const questions = parseCommentedDataset(await readFile(path.resolve(datasetPath), 'utf8'));
  const links = parseSubjectLinks(await readFile(subjectLinksPath, 'utf8'));
  const boards = controlPath
    ? parseExamBoards(await readFile(path.resolve(controlPath), 'utf8'))
    : new Map<string, string>();
  if (!controlPath) {
    console.log('Sem --control=controle_de_provas.csv: a banca organizadora fica em branco.');
  }
  const nodes = await loadCatalogNodes(apply);

  const plan = planCommentedImport(questions, links, nodes, boards);
  console.log(
    `Dataset: ${plan.total} questões | prontas: ${plan.rows.length} | rejeitadas: ${plan.rejected.length}`,
  );
  console.log('Por processo/ano:', plan.byProcessYear);
  console.log('Por grande área do catálogo:', plan.byArea);
  console.log(
    `Anuladas: ${plan.annulled} | dependentes de imagem (problematic): ${plan.problematic} | ` +
      `gabarito preliminar: ${plan.preliminary} | mais de uma alternativa aceita: ${plan.multipleAccepted}`,
  );
  if (plan.rejected.length > 0) console.log('Rejeitadas:', plan.rejected);
  if (plan.unusedLinks.length > 0) {
    console.log(`Mapeamentos sem questão no dataset (${plan.unusedLinks.length}):`, plan.unusedLinks.slice(0, 10));
  }

  if (!apply) {
    console.log(
      'Dry-run: nada gravado. Para gravar em teste: ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:comentadas -- --apply --file=<csv>',
    );
    return;
  }

  const written = await getDatabase().transaction(async (transaction) => {
    let writtenCount = 0;
    for (let offset = 0; offset < plan.rows.length; offset += INSERT_CHUNK_SIZE) {
      const rowsChunk = plan.rows.slice(offset, offset + INSERT_CHUNK_SIZE);
      const result = await transaction
        .insert(question)
        .values(rowsChunk)
        .onConflictDoUpdate({
          target: question.id,
          set: {
            subjectId: sql`excluded.subject_id`,
            statement: sql`excluded.statement`,
            alternatives: sql`excluded.alternatives`,
            correctAlternative: sql`excluded.correct_alternative`,
            acceptedAlternatives: sql`excluded.accepted_alternatives`,
            answerKey: sql`excluded.answer_key`,
            process: sql`excluded.process`,
            institution: sql`excluded.institution`,
            board: sql`excluded.board`,
            year: sql`excluded.year`,
            status: sql`excluded.status`,
            comment: sql`excluded.comment`,
            commentary: sql`excluded.commentary`,
          },
        })
        .returning({ id: question.id });
      writtenCount += result.length;
    }
    return writtenCount;
  });
  console.log(`Gravadas ${written} questões comentadas (novas ou atualizadas, idempotente).`);
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(
      'Importação das questões comentadas falhou:',
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  });
