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
import type { StoredMetacognition } from '../src/engine/question-selection';
import { metacognitionMatchesResult } from '../src/modules/question-bank/question-bank.service';

import {
  loadCatalogNodes,
  refuseProductionDatabase,
  requireTestEnvironment,
  selectTestDatabase,
} from './lib/acervo-test-database';

const INSERT_CHUNK_SIZE = 200;
const DEFAULT_SUBJECT_LINKS = 'scripts/data/commented-questions-subjects.json';
const LEGACY_PROCESS_ALIASES: [RegExp, string][] = [
  [/^ENARE(?:\s|$)/i, 'ENARE'],
  [/^(?:SES-PE|SUS-PE)(?:\s|$)/i, 'SES-PE'],
  [/^(?:FMUSP|USP)(?:-SP)?(?:\s|$)/i, 'USP-SP'],
];
const LEGACY_EXCLUDED_LABEL = /RP\b|RIBEIR/i;
const USER_DATA_EXISTS = sql`exists (select 1 from question_attempt where question_attempt.question_id = ${question.id})
  or exists (select 1 from question_session_item where question_session_item.question_id = ${question.id})
  or exists (select 1 from question_note where question_note.question_id = ${question.id})
  or exists (select 1 from question_highlight where question_highlight.question_id = ${question.id})`;

class ImportRefused extends Error {}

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
  else if (testDatabaseUrl) refuseProductionDatabase(testDatabaseUrl);

  if (undo) {
    const removed = await getDatabase()
      .delete(question)
      .where(
        sql`${question.id} like ${`${COMMENTED_ID_PREFIX}%`} and not (${USER_DATA_EXISTS})`,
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
  if (plan.warnings.length > 0) console.log(`Avisos (${plan.warnings.length}):`, plan.warnings);
  if (plan.unusedLinks.length > 0) {
    console.log(`Mapeamentos sem questão no dataset (${plan.unusedLinks.length}):`, plan.unusedLinks.slice(0, 10));
  }

  if (!apply) {
    console.log(
      'Dry-run: nada gravado. Para gravar em teste: ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:comentadas -- --apply --file=<csv> [--replace-legacy] [--force]',
    );
    return;
  }

  const summary = await getDatabase().transaction(async (transaction) => {
    const legacy = await overlappingLegacyQuestions(transaction, plan.rows);
    if (legacy.length > 0 && !replaceLegacy) {
      throw new ImportRefused(
        `${legacy.length} questões do acervo antigo cobrem as mesmas provas. Rótulos encontrados: ` +
          `${JSON.stringify(countBy(legacy, (row) => `${row.label} ${row.year}`))}. Confira se o ano do acervo antigo ` +
          'é o ano do processo (como no CSV) e rode com --replace-legacy para removê-las ' +
          '(as que têm tentativas, sessões, notas ou marcações ficam e são listadas).',
      );
    }
    const changed = await questionsWithChangedText(transaction, plan.rows);
    if (changed.length > 0 && !force) {
      throw new ImportRefused(
        `${changed.length} questões já gravadas mudariam de enunciado/alternativas e já têm dados de usuários ` +
          `(ex.: ${changed.slice(0, 3).map((row) => row.id).join(', ')}). Rode com --force para gravar: as marcações ` +
          'delas são apagadas e as respostas antigas passam a ser corrigidas pelo novo gabarito na mesma posição.',
      );
    }
    const previousStatus = await commentedStatuses(transaction);
    const keptLegacy = replaceLegacy ? await removeLegacyQuestions(transaction, legacy.map((row) => row.id)) : [];
    const highlightedIds = changed.filter((row) => row.highlighted).map((row) => row.id);
    if (highlightedIds.length > 0) {
      await transaction.execute(
        sql`delete from question_highlight where question_id in (${sql.join(
          highlightedIds.map((id) => sql`${id}`),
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
            status: sql`case when excluded.status = 'annulled' then excluded.status
              when ${question.status} = 'outdated' then ${question.status}
              else excluded.status end`,
            comment: sql`excluded.comment`,
            commentary: sql`excluded.commentary`,
          },
        })
        .returning({ id: question.id });
      writtenCount += result.length;
    }
    const retired = await retireDroppedQuestions(transaction, plan.rows);
    const rescored = await reconcileAttempts(transaction, previousStatus, new Set(retired.outdatedIds));
    return {
      writtenCount,
      rescored,
      retired,
      keptLegacy,
      removedLegacy: legacy.length - keptLegacy.length,
      highlightsCleared: highlightedIds.length,
      changedWithAttempts: changed.filter((row) => row.attempted).length,
    };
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
  if (summary.retired.removed + summary.retired.outdated > 0) {
    console.log(
      `Fora do plano atual: ${summary.retired.removed} removidas, ${summary.retired.outdated} marcadas 'outdated' ` +
        '(têm dados de usuário). Uma questão outdated só volta a ser servida se o status for trocado à mão.',
    );
  }
  if (summary.highlightsCleared > 0) {
    console.log(`Marcações apagadas por mudança de texto em ${summary.highlightsCleared} questões.`);
  }
  if (summary.changedWithAttempts > 0) {
    console.log(`Questões respondidas com texto alterado (--force): ${summary.changedWithAttempts}.`);
  }
  console.log(
    `Tentativas recalculadas: ${summary.rescored} (acerto, assunto ou anulação mudaram; subject_progress ajustado).`,
  );
}

function countBy<T>(items: T[], keyOf: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) counts[keyOf(item)] = (counts[keyOf(item)] ?? 0) + 1;
  return counts;
}

function legacyProcessOf(label: string | null): string | null {
  if (!label) return null;
  const trimmed = label.trim();
  if (LEGACY_EXCLUDED_LABEL.test(trimmed)) return null;
  return LEGACY_PROCESS_ALIASES.find(([pattern]) => pattern.test(trimmed))?.[1] ?? null;
}

interface LegacyOverlap {
  id: string;
  label: string;
  year: number | null;
}

async function overlappingLegacyQuestions(
  executor: Executor,
  rows: CommentedImportRow[],
): Promise<LegacyOverlap[]> {
  const covered = new Set(rows.map((row) => `${row.process}|${row.year}`));
  const legacy = await executor
    .select({ id: question.id, process: question.process, institution: question.institution, year: question.year })
    .from(question)
    .where(and(like(question.id, 'acervo:%'), notLike(question.id, `${COMMENTED_ID_PREFIX}%`)));
  return legacy.flatMap((row) => {
    const label = row.process ?? row.institution;
    const process = legacyProcessOf(label);
    return process !== null && covered.has(`${process}|${row.year}`)
      ? [{ id: row.id, label: label ?? '', year: row.year }]
      : [];
  });
}

async function removeLegacyQuestions(executor: Executor, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const removed = await executor
    .delete(question)
    .where(
      and(
        inArray(question.id, ids),
        sql`not (${USER_DATA_EXISTS})`,
      ),
    )
    .returning({ id: question.id });
  const removedIds = new Set(removed.map((row) => row.id));
  return ids.filter((id) => !removedIds.has(id));
}

interface ChangedQuestion {
  id: string;
  highlighted: boolean;
  attempted: boolean;
}

async function questionsWithChangedText(
  executor: Executor,
  rows: CommentedImportRow[],
): Promise<ChangedQuestion[]> {
  const used = await executor.execute<{
    id: string;
    statement: string;
    alternatives: string[];
    highlighted: boolean;
    attempted: boolean;
  }>(
    sql`select q.id, q.statement, q.alternatives,
        exists (select 1 from question_highlight h where h.question_id = q.id) as highlighted,
        (exists (select 1 from question_attempt a where a.question_id = q.id)
          or exists (select 1 from question_session_item i where i.question_id = q.id)) as attempted
      from question q
      where q.id like ${`${COMMENTED_ID_PREFIX}%`}
      for update`,
  );
  const incoming = new Map(rows.map((row) => [row.id, row]));
  return [...used]
    .filter((existing) => {
      const next = incoming.get(existing.id);
      if (next === undefined || !(existing.highlighted || existing.attempted)) return false;
      const statementChanged = existing.highlighted && next.statement !== existing.statement;
      return statementChanged || JSON.stringify(next.alternatives) !== JSON.stringify(existing.alternatives);
    })
    .map((existing) => ({ id: existing.id, highlighted: existing.highlighted, attempted: existing.attempted }));
}

async function commentedStatuses(executor: Executor): Promise<Map<string, string>> {
  const rows = await executor
    .select({ id: question.id, status: question.status })
    .from(question)
    .where(like(question.id, `${COMMENTED_ID_PREFIX}%`));
  return new Map(rows.map((row) => [row.id, row.status]));
}

async function retireDroppedQuestions(
  executor: Executor,
  rows: CommentedImportRow[],
): Promise<{ removed: number; outdated: number; outdatedIds: string[] }> {
  if (rows.length === 0) return { removed: 0, outdated: 0, outdatedIds: [] };
  const planned = rows.map((row) => sql`${row.id}`);
  const notPlanned = sql`${question.id} like ${`${COMMENTED_ID_PREFIX}%`}
    and ${question.id} not in (${sql.join(planned, sql`, `)})`;
  const removed = await executor
    .delete(question)
    .where(sql`${notPlanned} and not (${USER_DATA_EXISTS})`)
    .returning({ id: question.id });
  const outdated = await executor
    .update(question)
    .set({ status: 'outdated' })
    .where(sql`${notPlanned} and ${question.status} not in ('outdated', 'annulled')`)
    .returning({ id: question.id });
  return {
    removed: removed.length,
    outdated: outdated.length,
    outdatedIds: outdated.map((row) => row.id),
  };
}

async function reconcileAttempts(
  executor: Executor,
  previousStatus: Map<string, string>,
  retiredIds: Set<string>,
): Promise<number> {
  const attempts = await executor.execute<{
    id: string;
    user_id: string;
    question_id: string;
    logical_day: string;
    next_review_day: string | null;
    metacognition: StoredMetacognition | null;
    old_subject: string;
    new_subject: string;
    old_correct: boolean;
    new_correct: boolean;
    new_status: string;
  }>(
    sql`select a.id, a.user_id, a.question_id, a.logical_day::text as logical_day,
        a.next_review_day::text as next_review_day, a.metacognition,
        a.subject_id as old_subject, q.subject_id as new_subject,
        a.correct as old_correct, q.status as new_status,
        case when q.status = 'annulled' then true
          else (a.chosen_alternative = q.correct_alternative
            or coalesce(q.accepted_alternatives, '[]'::jsonb) @> to_jsonb(a.chosen_alternative))
        end as new_correct
      from question_attempt a join question q on q.id = a.question_id
      where q.id like ${`${COMMENTED_ID_PREFIX}%`}`,
  );
  let changedCount = 0;
  for (const row of attempts) {
    if (retiredIds.has(row.question_id)) continue;
    const oldCounted = previousStatus.get(row.question_id) !== 'annulled';
    const newCounted = row.new_status !== 'annulled';
    if (
      row.old_subject === row.new_subject &&
      row.old_correct === row.new_correct &&
      oldCounted === newCounted
    ) {
      continue;
    }
    changedCount += 1;
    if (oldCounted) {
      await executor.execute(
        sql`update subject_progress
          set questions_attempted = greatest(questions_attempted - 1, 0),
              questions_correct = greatest(questions_correct - ${row.old_correct ? 1 : 0}, 0)
          where user_id = ${row.user_id} and subject_id = ${row.old_subject}`,
      );
    }
    if (newCounted) {
      await executor.execute(
        sql`insert into subject_progress
            (user_id, subject_id, questions_attempted, questions_correct, last_review_day, next_review_day)
          values (${row.user_id}, ${row.new_subject}, 1, ${row.new_correct ? 1 : 0},
            ${row.logical_day}, ${row.next_review_day})
          on conflict (user_id, subject_id) do update
          set questions_attempted = subject_progress.questions_attempted + 1,
              questions_correct = subject_progress.questions_correct + ${row.new_correct ? 1 : 0},
              last_review_day = greatest(subject_progress.last_review_day, excluded.last_review_day),
              next_review_day = coalesce(subject_progress.next_review_day, excluded.next_review_day)`,
      );
    }
    const keepMetacognition =
      row.metacognition === null || metacognitionMatchesResult(row.metacognition, row.new_correct);
    await executor.execute(
      sql`update question_attempt
        set correct = ${row.new_correct}, subject_id = ${row.new_subject},
            metacognition = ${keepMetacognition ? row.metacognition : null}
        where id = ${row.id}`,
    );
  }
  return changedCount;
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    if (error instanceof ImportRefused) {
      console.error(`Importação recusada, nada gravado: ${error.message}`);
      process.exit(1);
    }
    console.error(
      'Importação das questões comentadas falhou:',
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  });
