import { z } from 'zod';

import type { QuestionCommentary } from '@/db/schema';

import type { CatalogNodeRef } from './acervo-import';

export const COMMENTED_ID_PREFIX = 'acervo:comentada:';

const MIN_ALTERNATIVES = 4;
const MAX_ALTERNATIVES = 5;
const ALTERNATIVE_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
const ANNULLED_ANSWER = 'ANULADA';
const PRELIMINARY_STATUS_PREFIX = 'pendente';
const LEAKED_SHARED_TEXT_PATTERN = /\s+(?:Caso \d+ \(Quest|TEXTO PARA AS QUEST)/i;
const EMBEDDED_MARKER_PATTERN = /(?:^|\s)\(?[A-E]\)\s/g;

const commentedRowSchema = z.object({
  banca: z.string().trim().min(1).max(100),
  ano: z.coerce.number().int().min(1900).max(2100),
  processo_seletivo: z.string().trim().min(1).max(300),
  especialidade: z.string().trim().min(1).max(100),
  numero_original: z.coerce.number().int().min(1).max(999),
  tema_principal: z.string().trim(),
  subtema: z.string().trim(),
  enunciado_original: z.string().trim().min(1),
  alternativas_originais: z.string().trim().min(1),
  gabarito_oficial: z.string().trim().min(1).max(20),
  comentario_alternativa_correta: z.string().trim().min(1),
  justificativa_a: z.string().trim(),
  justificativa_b: z.string().trim(),
  justificativa_c: z.string().trim(),
  justificativa_d: z.string().trim(),
  justificativa_e: z.string().trim(),
  o_que_voce_precisa_saber: z.string().trim(),
  conceito_chave: z.string().trim(),
  referencias_bibliograficas: z.string().trim(),
  link_prova_original: z.string().trim(),
  link_gabarito_oficial: z.string().trim(),
  situacao_questao: z.string().trim(),
  observacoes_atualizacoes: z.string().trim(),
});

export type CommentedQuestion = z.infer<typeof commentedRowSchema>;

const examControlRowSchema = z.object({
  banca: z.string().trim().min(1),
  ano_processo: z.coerce.number().int(),
  organizadora: z.string().trim(),
});

export interface CommentedSubjectLink {
  subjectId: string;
  dependsOnImage: boolean;
}

const subjectLinksSchema = z.record(
  z.string().min(1),
  z.object({ subject_id: z.string().min(1), depends_on_image: z.boolean() }),
);

export function parseCsv(raw: string): string[][] {
  const text = raw.startsWith('\uFEFF') ? raw.slice(1) : raw;
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  for (let position = 0; position < text.length; position += 1) {
    const character = text[position];
    if (quoted) {
      if (character === '"' && text[position + 1] === '"') {
        field += '"';
        position += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      record.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[position + 1] === '\n') position += 1;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error('CSV inválido: aspas sem fechamento.');
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records.filter((candidate) => candidate.some((value) => value.trim() !== ''));
}

function csvObjects(raw: string): { line: number; value: Record<string, string> }[] {
  const [header, ...records] = parseCsv(raw);
  if (!header) throw new Error('CSV vazio.');
  const columns = header.map((column) => column.trim());
  return records.map((record, index) => {
    if (record.length !== columns.length) {
      throw new Error(
        `Registro ${index + 2}: ${record.length} colunas, esperadas ${columns.length}.`,
      );
    }
    return {
      line: index + 2,
      value: Object.fromEntries(columns.map((column, columnIndex) => [column, record[columnIndex]])),
    };
  });
}

export function parseCommentedDataset(raw: string): CommentedQuestion[] {
  return csvObjects(raw).map(({ line, value }) => {
    const parsed = commentedRowSchema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new Error(
        `Registro ${line}: ${issue?.path.join('.') ?? ''} ${issue?.message ?? 'formato inválido'}.`,
      );
    }
    return parsed.data;
  });
}

export function parseExamBoards(raw: string): Map<string, string> {
  const boards = new Map<string, string>();
  for (const { line, value } of csvObjects(raw)) {
    const parsed = examControlRowSchema.safeParse(value);
    if (!parsed.success) throw new Error(`Controle de provas, registro ${line}: formato inválido.`);
    if (parsed.data.organizadora === '') continue;
    boards.set(`${parsed.data.banca}|${parsed.data.ano_processo}`, parsed.data.organizadora);
  }
  return boards;
}

export function parseSubjectLinks(raw: string): Map<string, CommentedSubjectLink> {
  const parsed = subjectLinksSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) throw new Error('Mapeamento de assuntos inválido.');
  return new Map(
    Object.entries(parsed.data).map(([key, link]) => [
      key,
      { subjectId: link.subject_id, dependsOnImage: link.depends_on_image },
    ]),
  );
}

export function commentedQuestionKey(
  question: Pick<CommentedQuestion, 'banca' | 'ano' | 'numero_original'>,
): string {
  const process = question.banca.trim().toLowerCase().replace(/\s+/g, '-');
  return `${process}-${question.ano}-q${String(question.numero_original).padStart(3, '0')}`;
}

function startsWithMarker(segment: string, letter: string): boolean {
  return new RegExp(`^\\(?${letter}\\)\\s`).test(`${segment} `);
}

function stripMarker(segment: string): string {
  return segment.replace(/^\(?[A-E]\)\s*/, '').trim();
}

function splitByMarkers(segments: string[]): string[] | null {
  const alternatives: string[] = [];
  for (const segment of segments) {
    const letter = ALTERNATIVE_LETTERS[alternatives.length];
    if (letter && startsWithMarker(segment, letter)) {
      alternatives.push(stripMarker(segment));
    } else if (alternatives.length > 0) {
      alternatives[alternatives.length - 1] = `${alternatives[alternatives.length - 1]}\n${segment.trim()}`;
    } else {
      return null;
    }
  }
  return alternatives;
}

function splitInline(text: string): string[] | null {
  const starts: number[] = [];
  let searchFrom = 0;
  for (const letter of ALTERNATIVE_LETTERS) {
    const pattern = new RegExp(`(^|\\s)\\(${letter}\\)\\s`, 'g');
    pattern.lastIndex = searchFrom;
    const match = pattern.exec(text);
    if (!match) break;
    const start = match.index + match[1].length;
    starts.push(start);
    searchFrom = start + 3;
  }
  if (starts.length === 0 || starts[0] !== 0) return null;
  return starts.map((start, index) => stripMarker(text.slice(start, starts[index + 1])));
}

function isValidAlternativeList(alternatives: string[] | null): alternatives is string[] {
  return (
    alternatives !== null &&
    alternatives.length >= MIN_ALTERNATIVES &&
    alternatives.length <= MAX_ALTERNATIVES &&
    alternatives.every(
      (alternative) =>
        alternative !== '' && (alternative.match(EMBEDDED_MARKER_PATTERN) ?? []).length < 2,
    )
  );
}

export function parseAlternatives(text: string): string[] | null {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  const candidates = [
    normalized.includes(' | ') ? splitByMarkers(normalized.split(' | ')) : null,
    normalized.includes('\n') ? splitByMarkers(normalized.split('\n').filter((line) => line.trim() !== '')) : null,
    splitInline(normalized),
  ];
  const alternatives = candidates.find(isValidAlternativeList) ?? null;
  if (!alternatives) return null;
  const lastIndex = alternatives.length - 1;
  const leaked = alternatives[lastIndex].search(LEAKED_SHARED_TEXT_PATTERN);
  if (leaked > 0) alternatives[lastIndex] = alternatives[lastIndex].slice(0, leaked).trim();
  return alternatives;
}

export type ParsedAnswer =
  | { kind: 'annulled' }
  | { kind: 'answered'; correctAlternative: number; acceptedAlternatives: number[] | null };

export function parseAnswer(answer: string, alternativeCount: number): ParsedAnswer | null {
  const normalized = answer.trim().toUpperCase();
  if (normalized === ANNULLED_ANSWER) return { kind: 'annulled' };
  const letters = normalized.split('/').map((letter) => letter.trim());
  const indexes = letters.map((letter) =>
    ALTERNATIVE_LETTERS.indexOf(letter as (typeof ALTERNATIVE_LETTERS)[number]),
  );
  if (indexes.some((index) => index < 0 || index >= alternativeCount)) return null;
  if (new Set(indexes).size !== indexes.length) return null;
  return {
    kind: 'answered',
    correctAlternative: indexes[0],
    acceptedAlternatives: indexes.length > 1 ? [...indexes].sort((first, second) => first - second) : null,
  };
}

function emptyToNull(value: string): string | null {
  return value === '' ? null : value;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function buildCommentary(
  question: CommentedQuestion,
  alternativeCount: number,
): QuestionCommentary {
  const explanations = [
    question.justificativa_a,
    question.justificativa_b,
    question.justificativa_c,
    question.justificativa_d,
    question.justificativa_e,
  ].slice(0, alternativeCount);
  return {
    mainTheme: emptyToNull(question.tema_principal),
    subtheme: emptyToNull(question.subtema),
    specialty: emptyToNull(question.especialidade),
    correctExplanation: question.comentario_alternativa_correta,
    alternativeExplanations: explanations.map(emptyToNull),
    keyPoints: emptyToNull(question.o_que_voce_precisa_saber),
    keyConcept: emptyToNull(question.conceito_chave),
    references: emptyToNull(question.referencias_bibliograficas),
    examUrl: isHttpUrl(question.link_prova_original) ? question.link_prova_original : null,
    answerKeyUrl: isHttpUrl(question.link_gabarito_oficial) ? question.link_gabarito_oficial : null,
    reviewStatus: emptyToNull(question.situacao_questao),
    updateNotes: emptyToNull(question.observacoes_atualizacoes),
  };
}

export interface CommentedImportRow {
  id: string;
  subjectId: string;
  statement: string;
  alternatives: string[];
  correctAlternative: number;
  acceptedAlternatives: number[] | null;
  answerKey: 'final' | 'preliminary';
  process: string;
  institution: string;
  board: string | null;
  year: number;
  status: 'valid' | 'annulled' | 'problematic';
  comment: string;
  commentary: QuestionCommentary;
  source: 'imported';
}

export type CommentedRejectionReason =
  | 'duplicate-key'
  | 'unmapped'
  | 'unknown-subject'
  | 'unparseable-alternatives'
  | 'invalid-answer';

export interface CommentedImportPlan {
  rows: CommentedImportRow[];
  total: number;
  rejected: { key: string; reason: CommentedRejectionReason; detail: string }[];
  byProcessYear: Record<string, number>;
  byArea: Record<string, number>;
  annulled: number;
  problematic: number;
  preliminary: number;
  multipleAccepted: number;
  unusedLinks: string[];
}

function areaOf(subjectId: string, byId: Map<string, CatalogNodeRef>): string {
  let current = byId.get(subjectId);
  while (current?.parentId) current = byId.get(current.parentId);
  return current?.name ?? 'sem área';
}

export function planCommentedImport(
  questions: CommentedQuestion[],
  links: Map<string, CommentedSubjectLink>,
  nodes: CatalogNodeRef[],
  boards: Map<string, string> = new Map(),
): CommentedImportPlan {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const plan: CommentedImportPlan = {
    rows: [],
    total: questions.length,
    rejected: [],
    byProcessYear: {},
    byArea: {},
    annulled: 0,
    problematic: 0,
    preliminary: 0,
    multipleAccepted: 0,
    unusedLinks: [],
  };
  const seenKeys = new Set<string>();
  for (const question of questions) {
    const key = commentedQuestionKey(question);
    if (seenKeys.has(key)) {
      plan.rejected.push({ key, reason: 'duplicate-key', detail: 'chave repetida no dataset' });
      continue;
    }
    seenKeys.add(key);
    const link = links.get(key);
    if (!link) {
      plan.rejected.push({ key, reason: 'unmapped', detail: 'sem assunto no mapeamento' });
      continue;
    }
    if (!byId.has(link.subjectId)) {
      plan.rejected.push({ key, reason: 'unknown-subject', detail: link.subjectId });
      continue;
    }
    const alternatives = parseAlternatives(question.alternativas_originais);
    if (!alternatives) {
      plan.rejected.push({
        key,
        reason: 'unparseable-alternatives',
        detail: question.alternativas_originais.slice(0, 120),
      });
      continue;
    }
    const answer = parseAnswer(question.gabarito_oficial, alternatives.length);
    if (!answer) {
      plan.rejected.push({ key, reason: 'invalid-answer', detail: question.gabarito_oficial });
      continue;
    }
    const preliminary = question.situacao_questao.toLowerCase().startsWith(PRELIMINARY_STATUS_PREFIX);
    const status =
      answer.kind === 'annulled' ? 'annulled' : link.dependsOnImage ? 'problematic' : 'valid';
    const row: CommentedImportRow = {
      id: `${COMMENTED_ID_PREFIX}${key}`,
      subjectId: link.subjectId,
      statement: question.enunciado_original,
      alternatives,
      correctAlternative: answer.kind === 'annulled' ? 0 : answer.correctAlternative,
      acceptedAlternatives: answer.kind === 'annulled' ? null : answer.acceptedAlternatives,
      answerKey: preliminary ? 'preliminary' : 'final',
      process: question.banca,
      institution: question.banca,
      board: boards.get(`${question.banca}|${question.ano}`) ?? null,
      year: question.ano,
      status,
      comment: question.comentario_alternativa_correta,
      commentary: buildCommentary(question, alternatives.length),
      source: 'imported',
    };
    plan.rows.push(row);
    const processYear = `${question.banca} ${question.ano}`;
    plan.byProcessYear[processYear] = (plan.byProcessYear[processYear] ?? 0) + 1;
    const area = areaOf(link.subjectId, byId);
    plan.byArea[area] = (plan.byArea[area] ?? 0) + 1;
    if (status === 'annulled') plan.annulled += 1;
    if (status === 'problematic') plan.problematic += 1;
    if (row.answerKey === 'preliminary') plan.preliminary += 1;
    if (row.acceptedAlternatives) plan.multipleAccepted += 1;
  }
  plan.unusedLinks = [...links.keys()].filter((key) => !seenKeys.has(key));
  return plan;
}
