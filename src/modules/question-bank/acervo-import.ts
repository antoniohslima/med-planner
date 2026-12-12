import { z } from 'zod';

const acervoQuestionSchema = z.object({
  id: z.string().trim().min(1).max(200),
  processo: z.string().trim().min(1).max(200),
  banca: z.string().trim().min(1).max(200),
  ano: z.number().int().min(1900).max(2100),
  edicao: z.string(),
  numero: z.number().int(),
  enunciado: z.string().trim().min(1),
  alternativas: z.record(z.string(), z.string().trim().min(1)),
  gabarito: z.string().trim().min(1).nullable(),
  anulada: z.boolean(),
  depende_imagem: z.boolean(),
  caminho_arvore: z.array(z.string().trim().min(1)).min(1),
  assunto_guia_id: z.number().int().nullable(),
});

export type AcervoQuestion = z.infer<typeof acervoQuestionSchema>;

export function parseAcervoDataset(raw: string): AcervoQuestion[] {
  return raw.split('\n').flatMap((line, lineIndex) => {
    if (line.trim() === '') return [];
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error(`Linha ${lineIndex + 1}: JSON inválido.`);
    }
    const parsed = acervoQuestionSchema.safeParse(value);
    if (!parsed.success) {
      throw new Error(`Linha ${lineIndex + 1}: ${parsed.error.issues[0]?.message ?? 'formato inválido'}.`);
    }
    return [parsed.data];
  });
}

const MAX_ALTERNATIVES = 5;

export interface CatalogNodeRef {
  id: string;
  parentId: string | null;
  name: string | null;
}

export interface ImportRow {
  id: string;
  subjectId: string;
  statement: string;
  alternatives: string[];
  correctAlternative: number;
  institution: string;
  board: string;
  year: number;
  status: 'valid' | 'annulled' | 'problematic';
  source: 'imported';
}

export type MatchKind = 'exact-path' | 'unique-name' | 'ancestor' | 'unlinked';

export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildCatalogIndex(nodes: CatalogNodeRef[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const byPath = new Map<string, string>();
  const byNodeName = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.name) continue;
    const names: string[] = [];
    let current: CatalogNodeRef | undefined = node;
    while (current?.name) {
      names.unshift(normalizeName(current.name));
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    byPath.set(names.join(' > '), node.id);
    const nodeName = normalizeName(node.name);
    byNodeName.set(nodeName, [...(byNodeName.get(nodeName) ?? []), node.id]);
  }
  return { byPath, byNodeName };
}

export function matchSubject(
  caminho: string[],
  index: ReturnType<typeof buildCatalogIndex>,
): { subjectId: string | null; kind: MatchKind } {
  const parts = caminho.map(normalizeName);
  const exact = index.byPath.get(parts.join(' > '));
  if (exact) return { subjectId: exact, kind: 'exact-path' };
  const nameMatches = index.byNodeName.get(parts[parts.length - 1]) ?? [];
  if (nameMatches.length === 1) return { subjectId: nameMatches[0], kind: 'unique-name' };
  for (let length = parts.length - 1; length >= 1; length -= 1) {
    const ancestor = index.byPath.get(parts.slice(0, length).join(' > '));
    if (ancestor) return { subjectId: ancestor, kind: 'ancestor' };
  }
  return { subjectId: null, kind: 'unlinked' };
}

export function toImportRow(
  question: AcervoQuestion,
  subjectId: string,
): ImportRow | null {
  const letters = Object.keys(question.alternativas).sort();
  if (letters.length < 2 || letters.length > MAX_ALTERNATIVES) return null;
  if (!question.gabarito && !question.anulada) return null;
  const acceptedLetter = question.gabarito?.split('/')[0]?.trim().toUpperCase();
  const correctAlternative = acceptedLetter
    ? letters.findIndex((letter) => letter.toUpperCase() === acceptedLetter)
    : 0;
  if (correctAlternative < 0) return null;
  return {
    id: `acervo:${question.id}`,
    subjectId,
    statement: question.enunciado,
    alternatives: letters.map((letter) => question.alternativas[letter]),
    correctAlternative,
    institution: question.processo,
    board: question.banca,
    year: question.ano,
    status: question.anulada
      ? 'annulled'
      : question.depende_imagem
        ? 'problematic'
        : 'valid',
    source: 'imported',
  };
}

export interface ImportPlan {
  rows: ImportRow[];
  total: number;
  invalid: number;
  byProcessYear: Record<string, number>;
  byMatchKind: Record<MatchKind, number>;
  annulled: number;
  hiddenByImage: number;
  unlinked: { id: string; caminho: string[] }[];
  treeCounts: Record<string, number>;
}

export function planImport(
  questions: AcervoQuestion[],
  nodes: CatalogNodeRef[],
): ImportPlan {
  const index = buildCatalogIndex(nodes);
  const plan: ImportPlan = {
    rows: [],
    total: questions.length,
    invalid: 0,
    byProcessYear: {},
    byMatchKind: { 'exact-path': 0, 'unique-name': 0, ancestor: 0, unlinked: 0 },
    annulled: 0,
    hiddenByImage: 0,
    unlinked: [],
    treeCounts: {},
  };
  for (const question of questions) {
    const { subjectId, kind } = matchSubject(question.caminho_arvore, index);
    plan.byMatchKind[kind] += 1;
    if (!subjectId) {
      plan.unlinked.push({ id: question.id, caminho: question.caminho_arvore });
      continue;
    }
    const row = toImportRow(question, subjectId);
    if (!row) {
      plan.invalid += 1;
      continue;
    }
    plan.rows.push(row);
    const key = `${question.processo} ${question.ano}`;
    plan.byProcessYear[key] = (plan.byProcessYear[key] ?? 0) + 1;
    if (row.status === 'annulled') plan.annulled += 1;
    if (row.status === 'problematic') plan.hiddenByImage += 1;
    const area = question.caminho_arvore[0] ?? 'sem área';
    plan.treeCounts[area] = (plan.treeCounts[area] ?? 0) + 1;
  }
  return plan;
}
