export interface AcervoQuestion {
  id: string;
  processo: string;
  banca: string;
  ano: number;
  edicao: string;
  numero: number;
  enunciado: string;
  alternativas: Record<string, string>;
  gabarito: string | null;
  anulada: boolean;
  depende_imagem: boolean;
  caminho_arvore: string[];
  assunto_guia_id: number | null;
}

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

export type MatchKind = 'exact-path' | 'leaf-name' | 'ancestor' | 'unlinked';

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
  const byLeafName = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.name) continue;
    const names: string[] = [];
    let current: CatalogNodeRef | undefined = node;
    while (current?.name) {
      names.unshift(normalizeName(current.name));
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    byPath.set(names.join(' > '), node.id);
    const leaf = normalizeName(node.name);
    byLeafName.set(leaf, [...(byLeafName.get(leaf) ?? []), node.id]);
  }
  return { byPath, byLeafName };
}

export function matchSubject(
  caminho: string[],
  index: ReturnType<typeof buildCatalogIndex>,
): { subjectId: string | null; kind: MatchKind } {
  const parts = caminho.map(normalizeName);
  const exact = index.byPath.get(parts.join(' > '));
  if (exact) return { subjectId: exact, kind: 'exact-path' };
  const leafMatches = index.byLeafName.get(parts[parts.length - 1]) ?? [];
  if (leafMatches.length === 1) return { subjectId: leafMatches[0], kind: 'leaf-name' };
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
  const correctAlternative = question.gabarito
    ? letters.indexOf(question.gabarito.toUpperCase().split('/')[0])
    : 0;
  if (letters.length < 2 || correctAlternative < 0) return null;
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
    byMatchKind: { 'exact-path': 0, 'leaf-name': 0, ancestor: 0, unlinked: 0 },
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
