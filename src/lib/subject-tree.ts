export type SubjectCountMode = 'new_only' | 'new_and_review' | 'review_only';

export interface SubjectAvailabilityCounts {
  totalQuestions: number;
  newQuestions: number;
  reviewQuestions: number;
}

export interface CatalogTreeNode {
  id: string;
  name: string;
  isSubject: boolean;
  children: CatalogTreeNode[];
}

export interface SubjectTreeNode extends Omit<CatalogTreeNode, 'children'> {
  children: SubjectTreeNode[];
  questionCount: number;
  selectedQuestionCount: number;
  selectedSubjectCount: number;
}

export function countForMode(
  availability: SubjectAvailabilityCounts | undefined,
  mode: SubjectCountMode,
): number {
  if (!availability) return 0;
  if (mode === 'new_only') return availability.newQuestions;
  if (mode === 'review_only') return availability.reviewQuestions;
  return availability.totalQuestions;
}

function normalizeSearchTerm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

function annotate(
  node: CatalogTreeNode,
  counts: ReadonlyMap<string, number>,
  selectedSubjectIds: ReadonlySet<string>,
): SubjectTreeNode {
  if (node.isSubject) {
    const questionCount = counts.get(node.id) ?? 0;
    const selected = selectedSubjectIds.has(node.id);
    return {
      ...node,
      children: [],
      questionCount,
      selectedQuestionCount: selected ? questionCount : 0,
      selectedSubjectCount: selected ? 1 : 0,
    };
  }
  const children = node.children
    .map((child) => annotate(child, counts, selectedSubjectIds))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return {
    ...node,
    children,
    questionCount: children.reduce((sum, child) => sum + child.questionCount, 0),
    selectedQuestionCount: children.reduce(
      (sum, child) => sum + child.selectedQuestionCount,
      0,
    ),
    selectedSubjectCount: children.reduce(
      (sum, child) => sum + child.selectedSubjectCount,
      0,
    ),
  };
}

export interface SubjectTreeOptions {
  search: string;
  showEmptySubjects: boolean;
}

function filterNode(
  node: SubjectTreeNode,
  term: string,
  ancestorMatched: boolean,
  selectedSubjectIds: ReadonlySet<string>,
  showEmptySubjects: boolean,
): SubjectTreeNode | null {
  const searching = term.length > 0;
  const matched =
    ancestorMatched || (searching && normalizeSearchTerm(node.name).includes(term));
  if (node.isSubject) {
    if (searching && !matched) return null;
    const visible =
      showEmptySubjects ||
      searching ||
      node.questionCount > 0 ||
      selectedSubjectIds.has(node.id);
    return visible ? node : null;
  }
  const children = node.children
    .map((child) =>
      filterNode(child, term, matched, selectedSubjectIds, showEmptySubjects),
    )
    .filter((child): child is SubjectTreeNode => child !== null);
  if (children.length === 0) return null;
  return { ...node, children };
}

export function buildSubjectTree(
  nodes: CatalogTreeNode[],
  counts: ReadonlyMap<string, number>,
  selectedSubjectIds: ReadonlySet<string>,
  options: SubjectTreeOptions,
): SubjectTreeNode[] {
  const term = normalizeSearchTerm(options.search);
  return nodes
    .map((node) => annotate(node, counts, selectedSubjectIds))
    .map((node) =>
      filterNode(node, term, false, selectedSubjectIds, options.showEmptySubjects),
    )
    .filter((node): node is SubjectTreeNode => node !== null);
}

export function collectSubjectIds(
  node: SubjectTreeNode,
  onlyWithQuestions: boolean,
): string[] {
  if (node.isSubject) {
    return !onlyWithQuestions || node.questionCount > 0 ? [node.id] : [];
  }
  return node.children.flatMap((child) =>
    collectSubjectIds(child, onlyWithQuestions),
  );
}
