import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { and, inArray, like, notLike, sql } from 'drizzle-orm';

import { type Executor, getDatabase } from '../src/db/client';
import { question } from '../src/db/schema';
import {
  COMMENTED_ID_PREFIX,
  parseCommentedDataset,
  parseExamBoards,
  parseSubjectLinks,
  planCommentedImport,
  type CommentedImportRow,
} from '../src/modules/question-bank/commented-import';

import {
  loadCatalogNodes,
  requireTestEnvironment,
  selectTestDatabase,
} from './lib/acervo-test-database';

const INSERT_CHUNK_SIZE = 200;
const DEFAULT_SUBJECT_LINKS = 'scripts/data/commented-questions-subjects.json';
const LEGACY_PROCESS_ALIASES: [RegExp, string][] = [
  [/ENARE/i, 'ENARE'],
  [/SES-PE|SUS-PE/i, 'SES-PE'],
  [/FMUSP|USP/i, 'USP-SP'],
];

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const undo = args.includes('--undo');
const force = args.includes('--force');
const replaceLegacy = args.includes('--replace-legacy');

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
      'Dry-run: nada gravado. Para gravar em teste: ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:comentadas -- --apply --file=<csv> [--replace-legacy] [--force]',
    );
    return;
  }

  const db = getDatabase();
  const legacyIds = await overlappingLegacyQuestionIds(db, plan.rows);
  if (legacyIds.length > 0 && !replaceLegacy) {
    throw new Error(
      `${legacyIds.length} questões do acervo antigo cobrem as mesmas provas (ex.: ${legacyIds.slice(0, 3).join(', ')}). ` +
        'Rode com --replace-legacy para removê-las antes (as que têm tentativas, sessões, notas ou marcações ficam e são listadas).',
    );
  }
  const textChanged = await questionsWithChangedText(db, plan.rows);
  if (textChanged.length > 0 && !force) {
    throw new Error(
      `${textChanged.length} questões já gravadas mudariam de enunciado/alternativas e têm marcações de usuários ` +
        `(ex.: ${textChanged.slice(0, 3).join(', ')}). Rode com --force para gravar e apagar essas marcações.`,
    );
  }

  const summary = await db.transaction(async (transaction) => {
    const keptLegacy = replaceLegacy ? await removeLegacyQuestions(transaction, legacyIds) : [];
    if (textChanged.length > 0) {
      await transaction.execute(
        sql`delete from question_highlight where question_id in (${sql.join(
          textChanged.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      );
    }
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
            status: sql`case when ${question.status} = 'outdated' then ${question.status} else excluded.status end`,
            comment: sql`excluded.comment`,
            commentary: sql`excluded.commentary`,
          },
        })
        .returning({ id: question.id });
      writtenCount += result.length;
    }
    const rescored = await reconcileAttempts(transaction);
    return { writtenCount, rescored, keptLegacy, removedLegacy: legacyIds.length - keptLegacy.length };
  });
  console.log(`Gravadas ${summary.writtenCount} questões comentadas (novas ou atualizadas, idempotente).`);
  if (replaceLegacy) {
    console.log(`Acervo antigo sobreposto: ${summary.removedLegacy} removidas.`);
    if (summary.keptLegacy.length > 0) {
      console.log(
        `Mantidas por terem dados de usuário (${summary.keptLegacy.length}); continuam duplicadas:`,
        summary.keptLegacy.slice(0, 10),
      );
    }
  }
  if (textChanged.length > 0) console.log(`Marcações apagadas por mudança de texto em ${textChanged.length} questões.`);
  console.log(
    `Tentativas recalculadas: ${summary.rescored} (acerto e/ou assunto mudaram; subject_progress ajustado).`,
  );
}

function legacyProcessOf(label: string | null): string | null {
  if (!label) return null;
  return LEGACY_PROCESS_ALIASES.find(([pattern]) => pattern.test(label))?.[1] ?? null;
}

async function overlappingLegacyQuestionIds(
  db: Executor,
  rows: CommentedImportRow[],
): Promise<string[]> {
  const covered = new Set(rows.map((row) => `${row.process}|${row.year}`));
  const legacy = await db
    .select({ id: question.id, process: question.process, institution: question.institution, year: question.year })
    .from(question)
    .where(and(like(question.id, 'acervo:%'), notLike(question.id, `${COMMENTED_ID_PREFIX}%`)));
  return legacy
    .filter((row) => {
      const process = legacyProcessOf(row.process) ?? legacyProcessOf(row.institution);
      return process !== null && covered.has(`${process}|${row.year}`);
    })
    .map((row) => row.id);
}

async function removeLegacyQuestions(executor: Executor, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const removed = await executor
    .delete(question)
    .where(
      and(
        inArray(question.id, ids),
        sql`not exists (select 1 from question_attempt where question_attempt.question_id = ${question.id})
          and not exists (select 1 from question_session_item where question_session_item.question_id = ${question.id})
          and not exists (select 1 from question_note where question_note.question_id = ${question.id})
          and not exists (select 1 from question_highlight where question_highlight.question_id = ${question.id})`,
      ),
    )
    .returning({ id: question.id });
  const removedIds = new Set(removed.map((row) => row.id));
  return ids.filter((id) => !removedIds.has(id));
}

async function questionsWithChangedText(db: Executor, rows: CommentedImportRow[]): Promise<string[]> {
  const highlighted = await db.execute<{ id: string; statement: string; alternatives: string[] }>(
    sql`select q.id, q.statement, q.alternatives from question q
      where q.id like ${`${COMMENTED_ID_PREFIX}%`}
        and exists (select 1 from question_highlight h where h.question_id = q.id)`,
  );
  const incoming = new Map(rows.map((row) => [row.id, row]));
  return [...highlighted]
    .filter((existing) => {
      const next = incoming.get(existing.id);
      return (
        next !== undefined &&
        (next.statement !== existing.statement ||
          JSON.stringify(next.alternatives) !== JSON.stringify(existing.alternatives))
      );
    })
    .map((existing) => existing.id);
}

async function reconcileAttempts(executor: Executor): Promise<number> {
  const changes = await executor.execute<{
    id: string;
    user_id: string;
    old_subject: string;
    new_subject: string;
    old_correct: boolean;
    new_correct: boolean;
  }>(
    sql`select a.id, a.user_id, a.subject_id as old_subject, q.subject_id as new_subject,
        a.correct as old_correct,
        case when q.status = 'annulled' then true
          else (a.chosen_alternative = q.correct_alternative
            or coalesce(q.accepted_alternatives, '[]'::jsonb) @> to_jsonb(a.chosen_alternative))
        end as new_correct
      from question_attempt a join question q on q.id = a.question_id
      where q.id like ${`${COMMENTED_ID_PREFIX}%`}`,
  );
  const changed = [...changes].filter(
    (row) => row.old_subject !== row.new_subject || row.old_correct !== row.new_correct,
  );
  for (const row of changed) {
    await executor.execute(
      sql`update subject_progress
        set questions_attempted = greatest(questions_attempted - 1, 0),
            questions_correct = greatest(questions_correct - ${row.old_correct ? 1 : 0}, 0)
        where user_id = ${row.user_id} and subject_id = ${row.old_subject}`,
    );
    await executor.execute(
      sql`insert into subject_progress (user_id, subject_id, questions_attempted, questions_correct)
        values (${row.user_id}, ${row.new_subject}, 1, ${row.new_correct ? 1 : 0})
        on conflict (user_id, subject_id) do update
        set questions_attempted = subject_progress.questions_attempted + 1,
            questions_correct = subject_progress.questions_correct + ${row.new_correct ? 1 : 0}`,
    );
    await executor.execute(
      sql`update question_attempt set correct = ${row.new_correct}, subject_id = ${row.new_subject}
        where id = ${row.id}`,
    );
  }
  return changed.length;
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
