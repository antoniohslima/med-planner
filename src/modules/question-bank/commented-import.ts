import { z } from 'zod';

import type { QuestionCommentary } from '@/db/schema';

import type { CatalogNodeRef } from './acervo-import';

export const COMMENTED_ID_PREFIX = 'acervo:comentada:';

const MIN_ALTERNATIVES = 4;
const MAX_ALTERNATIVES = 5;
const ALTERNATIVE_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
const ANNULLED_ANSWER = 'ANULADA';
const PRELIMINARY_STATUS_PREFIX = 'pendente';
const LEAKED_SHARED_TEXT_PATTERN = /(?:^|\s+)(?:\(?[A-E]\)\s*)?(?:Caso \d+ \(Quest|TEXTO PARA AS QUEST)/i;
const STATEMENT_NOTE_PATTERN = /\s+(Note e adote:[\s\S]*)$/;
const PLACEHOLDER_ALTERNATIVE_PATTERN = /^(?:\[imagem[^\]]*\]|\(?[A-E]\)(?:\s*\[imagem[^\]]*\])?)$/i;
const EMBEDDED_MARKER_PATTERN = /(?:^|\s)\(?[A-E]\)\s/g;
const LEAKED_FOOTER_PATTERN = /\s*GRUPO \d+\s*-\s*ÁREAS? BÁSICAS?[^\n]*$/i;
const IMAGE_ALTERNATIVE_PATTERN = /^\[imagem/i;
const PRIVATE_USE_BULLET_PATTERN = /\s*[\uE000-\uF8FF]\s*/g;
const LINE_BREAK_HYPHEN_PATTERN = /(\p{L}+)- (?!(?:e|ou|a|ao)\s)(\p{L})/gu;
const UNRESOLVED_REFERENCE_PATTERN =
  /quest[ãa]o anterior|quest[ãa]o \(?\d+|\(caso acima\)|do caso acima|caso anterior|ainda sobre (?:o|a) (?:caso|paciente)/i;
const PRODUCTION_NOTE_PATTERN =
  /do PDF|lida antes deste coment|conferid[ao]s? (?:visualmente|na p)|confirmad[ao]s? visualmente|renderizad|na extra[çc][ãa]o|\((?:[^()]{0,40}[,;] ?)?p\. ?\d|\b(?:na|da|nas|das) p\. ?\d|\bp[áa]gina \d|lid[ao]s? na p|imagem lida|\bo caderno\b|n[ãa]o inventar|n[ãa]o deve ser inventad|n[ãa]o cabe inventar|campo de gabarito|letra oficial recuper[áa]vel|material consultado/i;
const HIDDEN_NOTES_POINTER_PATTERN = /ver observa[çc]|nas observa[çc][õo]es/i;
const COMMERCIAL_SOURCE_PATTERN =
  /medway|osce ?labs|estrat[ée]gia ?med|med\.estrategia|afya|sanarmed|sanar\.com|medcel|medcof|qconcursos|apolo ?medicina|scribd|passeidireto|passei direto|docsity|romulopassos/i;
const SCORING_EXCLUSION_PATTERN = /anula|exclu[íi]da do c[áa]lculo|desconsiderad/i;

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

type AlternativeLetter = 'a' | 'b' | 'c' | 'd' | 'e';

export interface CommentedSubjectLink {
  subjectId: string;
  dependsOnImage: boolean;
  exclude?: string;
  explanationOrder?: AlternativeLetter[];
  hiddenExplanations?: AlternativeLetter[];
  textFixes?: [string, string][];
  answerOverride?: string;
  contextFrom?: string;
  contextUntil?: string;
}

const alternativeLetterSchema = z.enum(['a', 'b', 'c', 'd', 'e']);

const subjectLinksSchema = z.record(
  z.string().min(1),
  z.object({
    subject_id: z.string().min(1),
    depends_on_image: z.boolean(),
    exclude: z.string().min(1).optional(),
    explanation_order: z.array(alternativeLetterSchema).min(4).max(5).optional(),
    hidden_explanations: z.array(alternativeLetterSchema).optional(),
    text_fixes: z.array(z.tuple([z.string().min(1), z.string()])).optional(),
    answer_override: z.string().min(1).max(20).optional(),
    context_from: z.string().min(1).optional(),
    context_until: z.string().min(1).optional(),
  }),
);

export const OFFICIAL_SOURCE_HOSTS = [
  'gov.br',
  'inep.gov.br',
  'fuvest.br',
  'upenet.com.br',
  'institutoaocp.org.br',
] as const;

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
      {
        subjectId: link.subject_id,
        dependsOnImage: link.depends_on_image,
        exclude: link.exclude,
        explanationOrder: link.explanation_order,
        hiddenExplanations: link.hidden_explanations,
        textFixes: link.text_fixes,
        answerOverride: link.answer_override,
        contextFrom: link.context_from,
        contextUntil: link.context_until,
      },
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
        alternative !== '' &&
        !PLACEHOLDER_ALTERNATIVE_PATTERN.test(alternative) &&
        (alternative.match(EMBEDDED_MARKER_PATTERN) ?? []).length < 2,
    ) &&
    new Set(alternatives.map((alternative) => alternative.toLowerCase())).size === alternatives.length
  );
}

function cleanLastAlternative(alternatives: string[] | null): {
  alternatives: string[] | null;
  statementNote: string | null;
} {
  if (!alternatives || alternatives.length === 0) return { alternatives, statementNote: null };
  const cleaned = [...alternatives];
  const lastIndex = cleaned.length - 1;
  let statementNote: string | null = null;
  const note = STATEMENT_NOTE_PATTERN.exec(cleaned[lastIndex]);
  if (note) {
    statementNote = note[1].trim();
    cleaned[lastIndex] = cleaned[lastIndex].slice(0, note.index).trim();
  }
  const leaked = cleaned[lastIndex].search(LEAKED_SHARED_TEXT_PATTERN);
  if (leaked >= 0) cleaned[lastIndex] = cleaned[lastIndex].slice(0, leaked).trim();
  cleaned[lastIndex] = cleaned[lastIndex].replace(LEAKED_FOOTER_PATTERN, '').trim();
  return { alternatives: cleaned, statementNote };
}

export function parseAlternativesWithNote(text: string): {
  alternatives: string[];
  statementNote: string | null;
} | null {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  const candidates = [
    normalized.includes(' | ') ? splitByMarkers(normalized.split(' | ')) : null,
    normalized.includes('\n') ? splitByMarkers(normalized.split('\n').filter((line) => line.trim() !== '')) : null,
    splitInline(normalized),
  ].map(cleanLastAlternative);
  const match = candidates.find((candidate) => isValidAlternativeList(candidate.alternatives));
  return match?.alternatives ? { alternatives: match.alternatives, statementNote: match.statementNote } : null;
}

export function parseAlternatives(text: string): string[] | null {
  return parseAlternativesWithNote(text)?.alternatives ?? null;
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

export function normalizeExtractedText(text: string): string {
  return joinLineBreakHyphens(text.replace(PRIVATE_USE_BULLET_PATTERN, ' • ').replace(/^ • /, '• ').trim());
}

export function joinLineBreakHyphens(text: string): string {
  return text.replace(LINE_BREAK_HYPHEN_PATTERN, (match, word: string, next: string) => {
    const bothUppercase = word === word.toUpperCase() && next === next.toUpperCase();
    return word.length >= 3 || bothUppercase ? `${word}-${next}` : match;
  });
}

function emptyToNull(value: string): string | null {
  return value === '' ? null : value;
}

export function isOfficialSourceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    const host = url.hostname.toLowerCase();
    return OFFICIAL_SOURCE_HOSTS.some((official) => host === official || host.endsWith(`.${official}`));
  } catch {
    return false;
  }
}

function applyTextFixes(question: CommentedQuestion, fixes: [string, string][] = []): CommentedQuestion {
  if (fixes.length === 0) return question;
  const fixed = { ...question };
  const fields = [
    'enunciado_original',
    'alternativas_originais',
    'comentario_alternativa_correta',
    'justificativa_a',
    'justificativa_b',
    'justificativa_c',
    'justificativa_d',
    'justificativa_e',
    'o_que_voce_precisa_saber',
    'conceito_chave',
    'referencias_bibliograficas',
  ] as const;
  for (const field of fields) {
    fixed[field] = fixes.reduce((text, [from, to]) => text.split(from).join(to), fixed[field]);
  }
  return fixed;
}

export function buildCommentary(
  question: CommentedQuestion,
  alternativeCount: number,
  link: Pick<CommentedSubjectLink, 'explanationOrder' | 'hiddenExplanations'> = {},
): QuestionCommentary {
  const byLetter: Record<AlternativeLetter, string> = {
    a: question.justificativa_a,
    b: question.justificativa_b,
    c: question.justificativa_c,
    d: question.justificativa_d,
    e: question.justificativa_e,
  };
  const order = link.explanationOrder ?? (['a', 'b', 'c', 'd', 'e'] as AlternativeLetter[]);
  const hidden = new Set(link.hiddenExplanations ?? []);
  const explanations = order
    .slice(0, alternativeCount)
    .map((letter, index) =>
      hidden.has((['a', 'b', 'c', 'd', 'e'] as AlternativeLetter[])[index]) ? '' : byLetter[letter],
    );
  return {
    mainTheme: emptyToNull(question.tema_principal),
    subtheme: emptyToNull(question.subtema),
    specialty: emptyToNull(question.especialidade),
    correctExplanation: question.comentario_alternativa_correta,
    alternativeExplanations: explanations.map(emptyToNull),
    keyPoints: emptyToNull(question.o_que_voce_precisa_saber),
    keyConcept: emptyToNull(question.conceito_chave),
    references: emptyToNull(question.referencias_bibliograficas),
    examUrl: isOfficialSourceUrl(question.link_prova_original) ? question.link_prova_original : null,
    answerKeyUrl: isOfficialSourceUrl(question.link_gabarito_oficial)
      ? question.link_gabarito_oficial
      : null,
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
  comment: null;
  commentary: QuestionCommentary;
  source: 'imported';
}

export type CommentedRejectionReason =
  | 'duplicate-key'
  | 'excluded'
  | 'unmapped'
  | 'unknown-subject'
  | 'unparseable-alternatives'
  | 'invalid-answer'
  | 'subject-has-children'
  | 'annulled-image-dependent'
  | 'missing-context';

export interface CommentedImportPlan {
  rows: CommentedImportRow[];
  total: number;
  rejected: { key: string; reason: CommentedRejectionReason; detail: string }[];
  warnings: { key: string; detail: string }[];
  byProcessYear: Record<string, number>;
  byArea: Record<string, number>;
  annulled: number;
  problematic: number;
  preliminary: number;
  multipleAccepted: number;
  unusedLinks: string[];
}

function contextStatement(
  link: CommentedSubjectLink,
  sourceByKey: Map<string, CommentedQuestion>,
  links: Map<string, CommentedSubjectLink>,
): string | null {
  if (!link.contextFrom) return null;
  const source = sourceByKey.get(link.contextFrom);
  if (!source) return null;
  const parent = applyTextFixes(source, links.get(link.contextFrom)?.textFixes);
  const text = parent.enunciado_original;
  const cut = link.contextUntil ? text.indexOf(link.contextUntil) : text.length;
  if (cut <= 0) return null;
  return `[Caso da questão ${source.numero_original}] ${normalizeExtractedText(text.slice(0, cut))}`;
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
  const parentIds = new Set(nodes.map((node) => node.parentId).filter((id): id is string => id !== null));
  const sourceByKey = new Map(questions.map((candidate) => [commentedQuestionKey(candidate), candidate]));
  const plan: CommentedImportPlan = {
    rows: [],
    total: questions.length,
    rejected: [],
    warnings: [],
    byProcessYear: {},
    byArea: {},
    annulled: 0,
    problematic: 0,
    preliminary: 0,
    multipleAccepted: 0,
    unusedLinks: [],
  };
  const seenKeys = new Set<string>();
  for (const sourceQuestion of questions) {
    const key = commentedQuestionKey(sourceQuestion);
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
    if (link.exclude) {
      plan.rejected.push({ key, reason: 'excluded', detail: link.exclude });
      continue;
    }
    if (!byId.has(link.subjectId)) {
      plan.rejected.push({ key, reason: 'unknown-subject', detail: link.subjectId });
      continue;
    }
    if (parentIds.has(link.subjectId)) {
      plan.rejected.push({ key, reason: 'subject-has-children', detail: link.subjectId });
      continue;
    }
    const question = applyTextFixes(sourceQuestion, link.textFixes);
    const context = link.contextFrom ? contextStatement(link, sourceByKey, links) : null;
    if (link.contextFrom && context === null) {
      plan.rejected.push({ key, reason: 'missing-context', detail: link.contextFrom });
      continue;
    }
    const parsedAlternatives = parseAlternativesWithNote(question.alternativas_originais);
    const alternatives = parsedAlternatives?.alternatives.map(normalizeExtractedText) ?? null;
    if (!alternatives) {
      plan.rejected.push({
        key,
        reason: 'unparseable-alternatives',
        detail: question.alternativas_originais.slice(0, 120),
      });
      continue;
    }
    const answer = parseAnswer(link.answerOverride ?? question.gabarito_oficial, alternatives.length);
    if (!answer) {
      plan.rejected.push({ key, reason: 'invalid-answer', detail: link.answerOverride ?? question.gabarito_oficial });
      continue;
    }
    const dependsOnImage =
      link.dependsOnImage || alternatives.some((alternative) => IMAGE_ALTERNATIVE_PATTERN.test(alternative));
    if (answer.kind === 'annulled' && dependsOnImage) {
      plan.rejected.push({
        key,
        reason: 'annulled-image-dependent',
        detail: 'anulada e dependente de imagem: não há como responder nem gabarito para aprender',
      });
      continue;
    }
    const preliminary = question.situacao_questao.toLowerCase().startsWith(PRELIMINARY_STATUS_PREFIX);
    const status = answer.kind === 'annulled' ? 'annulled' : dependsOnImage ? 'problematic' : 'valid';
    const ownStatement = normalizeExtractedText(
      parsedAlternatives?.statementNote
        ? `${question.enunciado_original}\n\n${parsedAlternatives.statementNote}`
        : question.enunciado_original,
    );
    const statement = context ? `${context}\n\n${ownStatement}` : ownStatement;
    if (!context && UNRESOLVED_REFERENCE_PATTERN.test(question.enunciado_original) && status === 'valid') {
      plan.warnings.push({ key, detail: 'enunciado cita outra questão e não tem context_from' });
    }
    const builtCommentary = buildCommentary(question, alternatives.length, link);
    const officialLetter = question.gabarito_oficial.trim().toUpperCase();
    const commentary =
      link.answerOverride &&
      answer.kind === 'annulled' &&
      /^[A-E]$/.test(officialLetter) &&
      !SCORING_EXCLUSION_PATTERN.test(builtCommentary.correctExplanation)
        ? {
            ...builtCommentary,
            correctExplanation:
              `Questão excluída do cálculo do resultado pela banca. A letra divulgada como gabarito era ${officialLetter}, ` +
              `e o comentário abaixo discute essa alternativa, mas nenhuma resposta vale ponto.\n\n` +
              builtCommentary.correctExplanation,
          }
        : builtCommentary;
    const visibleCommentary = [
      commentary.correctExplanation,
      ...commentary.alternativeExplanations,
      commentary.keyPoints,
      commentary.keyConcept,
      commentary.references,
    ].join('\n');
    if (PRODUCTION_NOTE_PATTERN.test(visibleCommentary)) {
      plan.warnings.push({ key, detail: 'comentário contém nota interna de produção' });
    }
    if (HIDDEN_NOTES_POINTER_PATTERN.test(visibleCommentary)) {
      plan.warnings.push({ key, detail: 'comentário remete às observações, que o aluno não vê' });
    }
    if (COMMERCIAL_SOURCE_PATTERN.test(visibleCommentary)) {
      plan.warnings.push({ key, detail: 'comentário cita cursinho ou site comercial' });
    }
    const row: CommentedImportRow = {
      id: `${COMMENTED_ID_PREFIX}${key}`,
      subjectId: link.subjectId,
      statement,
      alternatives,
      correctAlternative: answer.kind === 'annulled' ? 0 : answer.correctAlternative,
      acceptedAlternatives: answer.kind === 'annulled' ? null : answer.acceptedAlternatives,
      answerKey: preliminary ? 'preliminary' : 'final',
      process: question.banca,
      institution: question.banca,
      board: boards.get(`${question.banca}|${question.ano}`) ?? null,
      year: question.ano,
      status,
      comment: null,
      commentary,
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
