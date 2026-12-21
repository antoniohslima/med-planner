'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { HighlightedText } from '@/components/ui/HighlightedText';
import {
  CheckIcon,
  ClockIcon,
  HighlighterIcon,
  LibraryIcon,
  NoteIcon,
  PauseIcon,
  PlayIcon,
  ScissorsIcon,
  SettingsIcon,
  XIcon,
} from '@/components/ui/icons';
import { Toggle } from '@/components/ui/Toggle';
import {
  QuestionCommentary,
  type QuestionAnswerKey,
  type QuestionCommentaryView,
} from '@/components/ui/QuestionCommentary';
import { QuestionNotes, type PersonalNote } from '@/components/ui/QuestionNotes';
import { ApiClientError, apiGet, apiSend } from '@/lib/api-client';
import { isUuid } from '@/shared/uuid';
import {
  nextSelectableAlternative,
  toggleCutAlternative,
} from '@/lib/cut-alternatives';
import { HIGHLIGHT_COLORS, type HighlightColor } from '@/lib/highlight-segments';
import { PROVISIONAL_REVIEW_INTERVAL_CONFIG } from '@/engine/review-intervals';
import {
  DEFAULT_SESSION_PREFERENCES,
  readSessionPreferences,
  saveSessionPreferences,
  type SessionControlAction,
  type SessionPreferences,
} from '@/lib/session-preferences';
import { useThemePreference } from '@/components/ui/ThemeToggle';
import {
  buildSubjectTree,
  collectSubjectIds,
  countForMode,
  type SubjectTreeNode,
} from '@/lib/subject-tree';

import { PomodoroChip, SessionSettingsPanel } from './SessionSettings';

type Metacognition = 'wrong' | 'correct' | 'guessed';
type QuestionSelectionMode = 'new_only' | 'new_and_review' | 'review_only';
type QuestionOrderMode = 'random' | 'sequential';

interface CatalogNode {
  id: string;
  name: string;
  isSubject: boolean;
  children: CatalogNode[];
}

interface QuestionHighlight {
  id: string;
  questionId: string;
  field: 'statement' | 'alternative';
  alternativeIndex: number | null;
  startOffset: number;
  endOffset: number;
  color: HighlightColor;
  createdAt: string;
}

interface PendingHighlight {
  questionId: string;
  field: 'statement' | 'alternative';
  alternativeIndex: number | null;
  startOffset: number;
  endOffset: number;
  top: number;
  left: number;
}

interface QuestionView {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectPath: string;
  statement: string;
  alternatives: string[];
  process: string | null;
  institution: string | null;
  board: string | null;
  year: number | null;
  examType: 'R1' | 'R+';
  status: 'valid' | 'annulled' | 'outdated' | 'problematic';
  source: 'example' | 'imported';
  answered: boolean;
  chosenAlternative: number | null;
  correct: boolean | null;
  correctAlternative: number | null;
  acceptedAlternatives: number[] | null;
  answerKey: QuestionAnswerKey;
  comment: string | null;
  commentary: QuestionCommentaryView | null;
  metacognition: Metacognition | null;
  nextReviewDay: string | null;
  notes: PersonalNote[];
  highlights: QuestionHighlight[];
}

interface GuidedDaySubject {
  subjectId: string;
  subjectName: string;
  kind: 'new' | 'review';
  requestedQuestions: number;
  targetQuestions: number;
  selectedQuestions: number;
  missing: boolean;
  shortageQuestions: number;
}

interface GuidedDay {
  logicalDay: string;
  planId: string;
  allocations: GuidedDaySubject[];
  missingSubjects: GuidedDaySubject[];
  shortageSubjects: GuidedDaySubject[];
  newQuestions: number;
  reviewQuestions: number;
  targetQuestions: number;
  tomorrowSubjects: { subjectId: string; subjectName: string; questions: number }[];
}

interface SessionView {
  id: string;
  name: string | null;
  kind: 'manual' | 'guided_day';
  logicalDay: string | null;
  guided: GuidedDay | null;
  status: 'in_progress' | 'paused' | 'finished';
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  currentPosition: number;
  elapsedSeconds: number;
  averageSecondsPerQuestion: number;
  lastActivityAt: string;
  questions: QuestionView[];
}

interface OngoingSession {
  id: string;
  name: string | null;
  kind: 'manual' | 'guided_day';
  logicalDay: string | null;
  status: 'in_progress' | 'paused' | 'finished';
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  currentPosition: number;
  elapsedSeconds: number;
  averageSecondsPerQuestion: number;
  lastActivityAt: string;
  createdAt: string;
}

interface SubjectAvailability {
  subjectId: string;
  totalQuestions: number;
  newQuestions: number;
  reviewQuestions: number;
  dueReviewQuestions: number;
}

interface Filters {
  processes: string[];
  years: number[];
  totalQuestions: number;
  exampleQuestions: number;
  availableQuestions: number;
  newQuestions: number;
  reviewQuestions: number;
  dueReviewQuestions: number;
  subjectAvailability: SubjectAvailability[];
}

interface StatisticsBucket {
  key: string;
  label: string;
  attempted: number;
  correct: number;
  accuracy: number;
}

interface Statistics {
  totalAttempted: number;
  totalCorrect: number;
  bySubject: StatisticsBucket[];
  byProcess: StatisticsBucket[];
}

const STATUS_LABEL: Record<QuestionView['status'], string> = {
  valid: '',
  annulled: 'Anulada',
  outdated: 'Desatualizada',
  problematic: 'Problemática',
};

function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes}min ${String(seconds % 60).padStart(2, '0')}s`;
  }
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${String(minutes % 60).padStart(2, '0')}min`;
}

function formatLastActivity(isoDate: string): string {
  const then = new Date(isoDate);
  const diffMinutes = Math.floor((Date.now() - then.getTime()) / 60_000);
  if (diffMinutes < 1) return 'agora há pouco';
  if (diffMinutes < 60) return `há ${diffMinutes} min`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `há ${diffHours} h`;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfThen = new Date(then);
  startOfThen.setHours(0, 0, 0, 0);
  const diffDays = Math.round((startOfToday.getTime() - startOfThen.getTime()) / 86_400_000);
  if (diffDays === 1) return 'ontem';
  return then.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

const HIGHLIGHT_DOT: Record<HighlightColor, string> = {
  yellow: 'var(--highlight-yellow)',
  green: 'var(--highlight-green)',
  pink: 'var(--highlight-pink)',
  blue: 'var(--highlight-blue)',
};

function textOffsetWithin(container: HTMLElement, node: Node, offset: number): number | null {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let total = 0;
  let current = walker.nextNode();
  while (current) {
    if (current === node) return total + offset;
    total += current.textContent?.length ?? 0;
    current = walker.nextNode();
  }
  return null;
}

function selectionWithin(
  container: HTMLElement,
): { startOffset: number; endOffset: number; top: number; left: number } | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) {
    return null;
  }
  const startOffset = textOffsetWithin(container, range.startContainer, range.startOffset);
  const endOffset = textOffsetWithin(container, range.endContainer, range.endOffset);
  if (startOffset === null || endOffset === null || endOffset <= startOffset) return null;
  if (container.textContent?.slice(startOffset, endOffset).trim().length === 0) return null;
  const rect = range.getBoundingClientRect();
  return {
    startOffset,
    endOffset,
    top: Math.max(8, rect.top - 52),
    left: Math.min(Math.max(8, rect.left), window.innerWidth - 248),
  };
}

export default function QuestionsPage() {
  const router = useRouter();
  const [catalogNodes, setCatalogNodes] = useState<CatalogNode[]>([]);
  const [filters, setFilters] = useState<Filters | null>(null);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [search, setSearch] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<Set<string>>(new Set());
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [showEmptySubjects, setShowEmptySubjects] = useState(false);
  const [quantityTouched, setQuantityTouched] = useState(false);
  const [processFilter, setProcessFilter] = useState('');
  const [blockName, setBlockName] = useState('');
  const [orderMode, setOrderMode] = useState<QuestionOrderMode>('random');
  const [year, setYear] = useState('');
  const [excludeAnnulled, setExcludeAnnulled] = useState(true);
  const [includeOutdated, setIncludeOutdated] = useState(false);
  const [includeProblematic, setIncludeProblematic] = useState(false);
  const [excludePreliminary, setExcludePreliminary] = useState(false);
  const [quantity, setQuantity] = useState(10);
  const [selectionMode, setSelectionMode] =
    useState<QuestionSelectionMode>('new_and_review');
  const [session, setSession] = useState<SessionView | null>(null);
  const [ongoingSessions, setOngoingSessions] = useState<OngoingSession[]>([]);
  const [paused, setPaused] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [sessionTiming, setSessionTiming] = useState<{
    baseSeconds: number;
    runningSince: number | null;
  }>({ baseSeconds: 0, runningSince: null });
  const questionAccumulatedRef = useRef(0);
  const questionSegmentStartRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [cutByQuestion, setCutByQuestion] = useState<Record<string, number[]>>({});
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    correctAlternative: number | null;
    acceptedAlternatives: number[];
    answerKey: QuestionAnswerKey;
    comment: string | null;
    commentary: QuestionCommentaryView | null;
    nextReviewDay: string | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notesOpenQuestionId, setNotesOpenQuestionId] = useState<string | null>(null);
  const [pendingHighlight, setPendingHighlight] = useState<PendingHighlight | null>(null);
  const suppressAlternativeClickUntilRef = useRef(0);
  const deepLinkHandledRef = useRef(false);
  const [preferences, setPreferences] = useState<SessionPreferences>(
    DEFAULT_SESSION_PREFERENCES,
  );
  const { mode: themeMode, setMode: updateThemeMode } = useThemePreference();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gamepadName, setGamepadName] = useState<string | null>(null);

  useEffect(() => {
    queueMicrotask(() => setPreferences(readSessionPreferences()));
  }, []);

  const updatePreferences = useCallback((next: SessionPreferences) => {
    setPreferences(next);
    saveSessionPreferences(next);
  }, []);

  const loadFilters = useCallback(async () => {
    const params = new URLSearchParams();
    if (processFilter) params.set('process', processFilter);
    if (year) params.set('year', year);
    if (!excludeAnnulled) params.set('include_annulled', 'true');
    if (includeOutdated) params.set('include_outdated', 'true');
    if (includeProblematic) params.set('include_problematic', 'true');
    if (excludePreliminary) params.set('exclude_preliminary', 'true');
    const query = params.toString();
    try {
      setFilters(
        await apiGet<Filters>(`/api/v1/questions/filters${query ? `?${query}` : ''}`),
      );
    } catch {
      setFilters(null);
    }
  }, [processFilter, year, excludeAnnulled, includeOutdated, includeProblematic, excludePreliminary]);

  const loadStatistics = useCallback(async () => {
    try {
      setStatistics(await apiGet<Statistics>('/api/v1/questions/statistics'));
    } catch {
      setStatistics(null);
    }
  }, []);

  const loadOngoingSessions = useCallback(async () => {
    try {
      const data = await apiGet<{ sessions: OngoingSession[] }>('/api/v1/questions/sessions');
      setOngoingSessions(data.sessions);
    } catch {
      setOngoingSessions([]);
    }
  }, []);

  const syncSessionTiming = useCallback((view: SessionView) => {
    setSessionTiming({
      baseSeconds: view.elapsedSeconds,
      runningSince: view.status === 'in_progress' ? Date.now() : null,
    });
    setNowTick(Date.now());
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const catalog = await apiGet<{ nodes: CatalogNode[] }>('/api/v1/catalog');
        setCatalogNodes(catalog.nodes);
      } catch {
        setError('Não foi possível carregar o banco de questões.');
      }
      await loadStatistics();
      await loadOngoingSessions();
    }
    void load();
  }, [loadStatistics, loadOngoingSessions]);

  useEffect(() => {
    async function run() {
      await loadFilters();
    }
    void run();
  }, [loadFilters]);

  useEffect(() => {
    if (!session || paused) return;
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [session, paused]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    questionAccumulatedRef.current = 0;
    questionSegmentStartRef.current = pausedRef.current ? null : Date.now();
  }, [session?.id, currentIndex]);

  useEffect(() => {
    if (!pendingHighlight) return;
    function closeOnOutsidePress(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-highlight-picker]')) setPendingHighlight(null);
    }
    document.addEventListener('mousedown', closeOnOutsidePress);
    return () => document.removeEventListener('mousedown', closeOnOutsidePress);
  }, [pendingHighlight]);

  const availabilityBySubject = useMemo(
    () =>
      new Map(
        (filters?.subjectAvailability ?? []).map((availability) => [
          availability.subjectId,
          availability,
        ]),
      ),
    [filters],
  );
  const subjectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const availability of filters?.subjectAvailability ?? []) {
      counts.set(
        availability.subjectId,
        countForMode(availability, selectionMode),
      );
    }
    return counts;
  }, [filters, selectionMode]);
  const subjectTree = useMemo(
    () =>
      buildSubjectTree(catalogNodes, subjectCounts, selectedSubjects, {
        search,
        showEmptySubjects,
      }),
    [catalogNodes, subjectCounts, selectedSubjects, search, showEmptySubjects],
  );
  const selectedAvailability = useMemo(
    () =>
      [...selectedSubjects]
        .map((subjectId) => availabilityBySubject.get(subjectId))
        .filter((availability): availability is SubjectAvailability => !!availability)
        .reduce(
          (sum, availability) => ({
            totalQuestions: sum.totalQuestions + availability.totalQuestions,
            newQuestions: sum.newQuestions + availability.newQuestions,
            reviewQuestions: sum.reviewQuestions + availability.reviewQuestions,
            dueReviewQuestions:
              sum.dueReviewQuestions + availability.dueReviewQuestions,
          }),
          {
            totalQuestions: 0,
            newQuestions: 0,
            reviewQuestions: 0,
            dueReviewQuestions: 0,
          },
        ),
    [availabilityBySubject, selectedSubjects],
  );
  const availableForMode =
    selectionMode === 'new_only'
      ? selectedAvailability.newQuestions
      : selectionMode === 'review_only'
        ? selectedAvailability.reviewQuestions
        : selectedAvailability.totalQuestions;
  const maximumQuantity = Math.min(100, availableForMode);

  const effectiveQuantity =
    maximumQuantity > 0
      ? quantityTouched
        ? Math.min(quantity, maximumQuantity)
        : maximumQuantity
      : quantity;

  function toggleExpanded(nodeId: string) {
    setExpandedNodes((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }

  function toggleBranch(node: SubjectTreeNode) {
    const subjectIds = collectSubjectIds(node, true);
    if (subjectIds.length === 0) return;
    setSelectedSubjects((current) => {
      const next = new Set(current);
      const allSelected = subjectIds.every((subjectId) => next.has(subjectId));
      for (const subjectId of subjectIds) {
        if (allSelected) next.delete(subjectId);
        else next.add(subjectId);
      }
      return next;
    });
  }

  function toggleSubject(subjectId: string) {
    setSelectedSubjects((current) => {
      const next = new Set(current);
      if (next.has(subjectId)) next.delete(subjectId);
      else next.add(subjectId);
      return next;
    });
  }

  async function startSession() {
    setBusy(true);
    setError(null);
    try {
      const data = await apiSend<{ session: SessionView }>('/api/v1/questions/sessions', 'POST', {
        subject_ids: [...selectedSubjects],
        name: blockName.trim() || null,
        order: orderMode,
        process: processFilter || null,
        year: year ? Number(year) : null,
        include_annulled: !excludeAnnulled,
        include_outdated: includeOutdated,
        include_problematic: includeProblematic,
        exclude_preliminary: excludePreliminary,
        quantity: Math.max(1, effectiveQuantity),
        mode: selectionMode,
      });
      setSession(data.session);
      syncSessionTiming(data.session);
      setPaused(false);
      setCurrentIndex(0);
      setChosen(null);
      setFeedback(null);
    } catch (e) {
      setError(
        !(e instanceof ApiClientError && e.status === 422)
          ? 'Não foi possível criar a sessão de questões.'
          : selectionMode === 'new_only'
            ? 'Não há questões novas disponíveis com esses filtros. Tente Novas + revisões ou amplie a seleção.'
            : selectionMode === 'review_only'
              ? 'Não há questões de revisão disponíveis com esses filtros. Tente outro modo ou amplie a seleção.'
              : 'Nenhuma questão encontrada com esses filtros. Tente ampliar a seleção.',
      );
    } finally {
      setBusy(false);
    }
  }

  const continueSession = useCallback(async (sessionId: string) => {
    setBusy(true);
    setError(null);
    try {
      const data = await apiSend<{ session: SessionView }>(
        `/api/v1/questions/sessions/${encodeURIComponent(sessionId)}/resume`,
        'POST',
      );
      const view = data.session;
      let index = Math.min(view.currentPosition, view.questions.length);
      const atPosition = view.questions[index];
      if (atPosition && atPosition.answered && atPosition.metacognition !== null) {
        const nextIndex = view.questions.findIndex((question) => !question.answered);
        index = nextIndex === -1 ? view.questions.length : nextIndex;
      }
      const current = view.questions[index];
      setSession(view);
      syncSessionTiming(view);
      setPaused(false);
      setCurrentIndex(index);
      if (current && current.answered && current.metacognition === null) {
        setChosen(current.chosenAlternative);
        setFeedback({
          correct: current.correct === true,
          correctAlternative: current.correctAlternative,
          acceptedAlternatives:
            current.acceptedAlternatives ??
            (current.correctAlternative === null ? [] : [current.correctAlternative]),
          answerKey: current.answerKey,
          comment: current.comment,
          commentary: current.commentary,
          nextReviewDay: current.nextReviewDay,
        });
      } else {
        setChosen(null);
        setFeedback(null);
      }
    } catch {
      setError('Não foi possível retomar a sessão.');
    } finally {
      setBusy(false);
    }
  }, [syncSessionTiming]);

  useEffect(() => {
    if (deepLinkHandledRef.current) return;
    const sessionId = new URLSearchParams(window.location.search).get('session_id');
    if (!sessionId || !isUuid(sessionId)) return;
    deepLinkHandledRef.current = true;
    const guidedSessionId = sessionId;
    async function run() {
      await continueSession(guidedSessionId);
    }
    void run();
  }, [continueSession]);

  async function pauseSession() {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const data = await apiSend<{ session: SessionView }>(
        `/api/v1/questions/sessions/${session.id}/pause`,
        'POST',
        { current_position: currentIndex },
      );
      if (questionSegmentStartRef.current !== null) {
        questionAccumulatedRef.current +=
          (Date.now() - questionSegmentStartRef.current) / 1000;
        questionSegmentStartRef.current = null;
      }
      setSession(data.session);
      syncSessionTiming(data.session);
      setPaused(true);
    } catch {
      setError('Não foi possível pausar a sessão.');
    } finally {
      setBusy(false);
    }
  }

  async function resumeFromPause() {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const data = await apiSend<{ session: SessionView }>(
        `/api/v1/questions/sessions/${session.id}/resume`,
        'POST',
      );
      setSession(data.session);
      syncSessionTiming(data.session);
      questionSegmentStartRef.current = Date.now();
      setPaused(false);
    } catch {
      setError('Não foi possível retomar a sessão.');
    } finally {
      setBusy(false);
    }
  }

  function leaveToBuilder() {
    window.history.replaceState(null, '', '/questions');
    setSession(null);
    setPaused(false);
    setCurrentIndex(0);
    setChosen(null);
    setFeedback(null);
    setSessionTiming({ baseSeconds: 0, runningSince: null });
    void loadOngoingSessions();
  }

  const currentQuestion = session?.questions[currentIndex] ?? null;
  const cutAlternatives = new Set(
    currentQuestion ? (cutByQuestion[currentQuestion.id] ?? []) : [],
  );

  function toggleCut(index: number) {
    if (!currentQuestion || busy || feedback !== null) return;
    const result = toggleCutAlternative(cutAlternatives, index, chosen);
    setCutByQuestion((current) => ({
      ...current,
      [currentQuestion.id]: [...result.cut],
    }));
    setChosen(result.chosen);
  }

  function updateQuestionInSession(
    questionId: string,
    change: (question: QuestionView) => QuestionView,
  ) {
    setSession((current) =>
      current
        ? {
            ...current,
            questions: current.questions.map((question) =>
              question.id === questionId ? change(question) : question,
            ),
          }
        : current,
    );
  }

  async function createNote(body: string) {
    if (!currentQuestion) return;
    const data = await apiSend<{ note: PersonalNote }>('/api/v1/questions/notes', 'POST', {
      question_id: currentQuestion.id,
      body,
    });
    updateQuestionInSession(currentQuestion.id, (question) => ({
      ...question,
      notes: [data.note, ...question.notes],
    }));
  }

  async function updateNote(noteId: string, body: string) {
    if (!currentQuestion) return;
    const data = await apiSend<{ note: PersonalNote }>(
      `/api/v1/questions/notes/${noteId}`,
      'PATCH',
      { body },
    );
    updateQuestionInSession(currentQuestion.id, (question) => ({
      ...question,
      notes: question.notes.map((note) => (note.id === noteId ? data.note : note)),
    }));
  }

  async function deleteNote(noteId: string) {
    if (!currentQuestion) return;
    await apiSend(`/api/v1/questions/notes/${noteId}`, 'DELETE');
    updateQuestionInSession(currentQuestion.id, (question) => ({
      ...question,
      notes: question.notes.filter((note) => note.id !== noteId),
    }));
  }

  function captureSelection(
    container: HTMLElement,
    field: PendingHighlight['field'],
    alternativeIndex: number | null,
  ) {
    if (!preferences.highlightEnabled) return;
    const selected = selectionWithin(container);
    if (!selected) return;
    suppressAlternativeClickUntilRef.current = Date.now() + 400;
    if (!currentQuestion) return;
    setPendingHighlight({ questionId: currentQuestion.id, field, alternativeIndex, ...selected });
  }

  async function createHighlight(color: HighlightColor) {
    if (!currentQuestion || !pendingHighlight) return;
    try {
      const data = await apiSend<{ highlight: QuestionHighlight }>(
        '/api/v1/questions/highlights',
        'POST',
        {
          question_id: currentQuestion.id,
          field: pendingHighlight.field,
          alternative_index: pendingHighlight.alternativeIndex,
          start_offset: pendingHighlight.startOffset,
          end_offset: pendingHighlight.endOffset,
          color,
        },
      );
      updateQuestionInSession(currentQuestion.id, (question) => ({
        ...question,
        highlights: [...question.highlights, data.highlight],
      }));
      setPendingHighlight(null);
      window.getSelection()?.removeAllRanges();
    } catch {
      setError('Não foi possível salvar a marcação.');
    }
  }

  async function deleteHighlight(highlightId: string) {
    if (!currentQuestion) return;
    try {
      await apiSend(`/api/v1/questions/highlights/${highlightId}`, 'DELETE');
      updateQuestionInSession(currentQuestion.id, (question) => ({
        ...question,
        highlights: question.highlights.filter(
          (highlight) => highlight.id !== highlightId,
        ),
      }));
    } catch {
      setError('Não foi possível remover a marcação.');
    }
  }

  async function answer() {
    if (!session || !currentQuestion || chosen === null) return;
    setBusy(true);
    setError(null);
    try {
      const segmentSeconds =
        questionSegmentStartRef.current !== null
          ? (Date.now() - questionSegmentStartRef.current) / 1000
          : 0;
      const durationSeconds = Math.round(questionAccumulatedRef.current + segmentSeconds);
      const result = await apiSend<{
        correct: boolean;
        correctAlternative: number | null;
        acceptedAlternatives: number[];
        answerKey: QuestionAnswerKey;
        comment: string | null;
        commentary: QuestionCommentaryView | null;
        nextReviewDay: string;
      }>(`/api/v1/questions/sessions/${session.id}/answer`, 'POST', {
        question_id: currentQuestion.id,
        chosen_alternative: chosen,
        duration_seconds: durationSeconds,
      });
      setFeedback(result);
      // Reflect the answer right away (counter and progress bar), without waiting for
      // the metacognition step to refetch the session.
      setSession((current) =>
        current === null
          ? current
          : {
              ...current,
              answeredCount: current.questions[currentIndex]?.answered
                ? current.answeredCount
                : current.answeredCount + 1,
              correctCount:
                !current.questions[currentIndex]?.answered &&
                result.correct &&
                current.questions[currentIndex]?.status !== 'annulled'
                  ? current.correctCount + 1
                  : current.correctCount,
              questions: current.questions.map((question, index) =>
                index === currentIndex
                  ? {
                      ...question,
                      answered: true,
                      chosenAlternative: chosen,
                      correct: result.correct,
                      correctAlternative: result.correctAlternative,
                      acceptedAlternatives: result.acceptedAlternatives,
                      comment: result.comment,
                      commentary: result.commentary,
                      nextReviewDay: result.nextReviewDay,
                    }
                  : question,
              ),
            },
      );
    } catch {
      setError('Não foi possível registrar a resposta.');
    } finally {
      setBusy(false);
    }
  }

  async function registerMetacognition(metacognition: Metacognition) {
    if (!session || !currentQuestion) return;
    setBusy(true);
    setError(null);
    try {
      await apiSend(`/api/v1/questions/sessions/${session.id}/metacognition`, 'POST', {
        question_id: currentQuestion.id,
        metacognition,
      });
      const refreshed = await apiGet<{ session: SessionView }>(
        `/api/v1/questions/sessions/${session.id}`,
      );
      setSession(refreshed.session);
      syncSessionTiming(refreshed.session);
      setFeedback(null);
      setChosen(null);
      const nextIndex = refreshed.session.questions.findIndex((question) => !question.answered);
      setCurrentIndex(nextIndex === -1 ? refreshed.session.questions.length : nextIndex);
      await loadStatistics();
      if (nextIndex === -1) await loadOngoingSessions();
    } catch {
      setError('Não foi possível registrar a metacognição.');
    } finally {
      setBusy(false);
    }
  }

  async function leaveSession() {
    if (!session) return;
    if (!paused && session.status !== 'finished') {
      setBusy(true);
      try {
        await apiSend(`/api/v1/questions/sessions/${session.id}/pause`, 'POST', {
          current_position: currentIndex,
        });
      } catch {
        setError('Não foi possível pausar a sessão ao sair.');
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    setSettingsOpen(false);
    leaveToBuilder();
  }

  function handleControlAction(action: SessionControlAction) {
    if (!session || !currentQuestion || busy) return;
    if (action === 'pause') {
      if (paused) void resumeFromPause();
      else void pauseSession();
      return;
    }
    if (paused) return;
    if (action === 'confirm') {
      if (feedback === null && chosen !== null) void answer();
      return;
    }
    if (action === 'alternativePrev' || action === 'alternativeNext') {
      if (feedback !== null) return;
      const next = nextSelectableAlternative(
        currentQuestion.alternatives.length,
        chosen,
        action === 'alternativeNext' ? 1 : -1,
        cutAlternatives,
      );
      setChosen(next);
      return;
    }
    if (feedback === null) return;
    if (action === 'wrong' && !feedback.correct) void registerMetacognition('wrong');
    if (action === 'correct' && feedback.correct) void registerMetacognition('correct');
    if (action === 'guessed') void registerMetacognition('guessed');
  }

  const controlActionRef = useRef(handleControlAction);
  const preferencesRef = useRef(preferences);
  const feedbackRef = useRef(feedback);
  const sessionActiveRef = useRef(false);
  const selectableAlternativeCountRef = useRef(0);
  const cutAlternativesRef = useRef<ReadonlySet<number>>(new Set());
  useEffect(() => {
    controlActionRef.current = handleControlAction;
    preferencesRef.current = preferences;
    feedbackRef.current = feedback;
    sessionActiveRef.current = session !== null && currentQuestion !== null && !settingsOpen;
    selectableAlternativeCountRef.current =
      currentQuestion && !busy && !paused ? currentQuestion.alternatives.length : 0;
    cutAlternativesRef.current = cutAlternatives;
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        !sessionActiveRef.current ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        event.key === 'Enter' &&
        target?.closest('button, a, [role="button"]') &&
        !target.closest('[data-alternative]')
      ) {
        return;
      }
      const act = controlActionRef.current;
      if (event.key >= '1' && event.key <= '5') {
        const alternativeIndex = Number(event.key) - 1;
        if (
          feedbackRef.current === null &&
          alternativeIndex < selectableAlternativeCountRef.current &&
          !cutAlternativesRef.current.has(alternativeIndex)
        ) {
          setChosen(alternativeIndex);
          event.preventDefault();
        }
      } else if (event.key === 'Enter') {
        act('confirm');
        event.preventDefault();
      } else if (event.key === 'ArrowUp') {
        act('alternativePrev');
        event.preventDefault();
      } else if (event.key === 'ArrowDown') {
        act(feedbackRef.current === null ? 'alternativeNext' : 'guessed');
        event.preventDefault();
      } else if (event.key === 'ArrowLeft') {
        act('wrong');
        event.preventDefault();
      } else if (event.key === 'ArrowRight') {
        act('correct');
        event.preventDefault();
      } else if (event.key.toLowerCase() === 'p') {
        act('pause');
        event.preventDefault();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let frame = 0;
    const previouslyPressed = new Set<number>();
    function poll() {
      const gamepads = navigator.getGamepads?.() ?? [];
      const gamepad = [...gamepads].find((entry) => entry !== null) ?? null;
      setGamepadName((current) => {
        const next = gamepad ? gamepad.id : null;
        return current === next ? current : next;
      });
      if (gamepad && sessionActiveRef.current && preferencesRef.current.gamepadEnabled) {
        const mapping = preferencesRef.current.gamepadMapping;
        (Object.keys(mapping) as SessionControlAction[]).forEach((action) => {
          const buttonIndex = mapping[action];
          const pressed = gamepad.buttons[buttonIndex]?.pressed === true;
          if (pressed && !previouslyPressed.has(buttonIndex)) {
            controlActionRef.current(action);
          }
        });
        previouslyPressed.clear();
        gamepad.buttons.forEach((button, index) => {
          if (button.pressed) previouslyPressed.add(index);
        });
      }
      frame = requestAnimationFrame(poll);
    }
    frame = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(frame);
  }, []);

  if (session && currentIndex >= session.questions.length) {
    const accuracy =
      session.totalQuestions > 0
        ? Math.round((session.correctCount / session.totalQuestions) * 100)
        : 0;
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-[-0.02em]">
          <LibraryIcon size={26} className="text-[var(--accent)]" /> Questões
        </h1>
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--accent-soft)]">
            <CheckIcon size={30} strokeWidth={2.6} className="text-[var(--accent)]" />
          </span>
          <span className="text-xl font-bold">
            {session.kind === 'guided_day'
              ? 'Resumo do dia'
              : session.name
                ? `${session.name} — concluído`
                : 'Sessão concluída'}
          </span>
          <p className="tnum text-sm text-[var(--muted)]">
            {session.answeredCount} questões feitas · {session.correctCount} acertos (
            {accuracy}%). Errei volta em {PROVISIONAL_REVIEW_INTERVAL_CONFIG.wrongDays}{' '}
            dias e Chutei em {PROVISIONAL_REVIEW_INTERVAL_CONFIG.guessedDays} dias;
            Acertei segue a cadência do assunto.
          </p>
          {session.guided && (
            <p className="tnum text-sm text-[var(--muted)]">
              {session.guided.newQuestions} questões novas e{' '}
              {session.guided.reviewQuestions} revisões do plano de hoje.
            </p>
          )}
          {session.guided && session.guided.missingSubjects.length > 0 && (
            <p className="max-w-xl rounded-[8px] bg-[var(--surface-2)] px-3 py-2 text-xs leading-relaxed text-[var(--muted)]">
              Sem questões no acervo para:{' '}
              {session.guided.missingSubjects
                .map((subject) => subject.subjectName)
                .join(', ')}
              . Esses assuntos continuam pendentes no plano.
            </p>
          )}
          {session.guided && (
            <div className="flex max-w-xl flex-col gap-1 text-sm text-[var(--muted)]">
              <span className="font-semibold text-[var(--text)]">O que volta amanhã</span>
              {session.guided.tomorrowSubjects.length > 0 ? (
                <span>
                  {session.guided.tomorrowSubjects
                    .map(
                      (subject) =>
                        `${subject.subjectName} (${subject.questions} ${
                          subject.questions === 1 ? 'questão' : 'questões'
                        })`,
                    )
                    .join(' · ')}
                </span>
              ) : (
                <span>Nenhum assunto com revisão vencendo amanhã.</span>
              )}
            </div>
          )}
          <p className="tnum flex items-center gap-1.5 text-sm text-[var(--muted)]">
            <ClockIcon size={16} />
            Tempo total {formatDuration(session.elapsedSeconds)} · média de{' '}
            {formatDuration(session.averageSecondsPerQuestion)} por questão
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {session.kind === 'guided_day' && (
              <Button onClick={() => router.push('/')}>Voltar ao plano</Button>
            )}
            <Button
              variant={session.kind === 'guided_day' ? 'secondary' : 'primary'}
              onClick={leaveToBuilder}
            >
              {session.kind === 'guided_day'
                ? 'Montar sessão manual'
                : 'Criar outra sessão'}
            </Button>
          </div>
        </Card>
        <StatisticsCard statistics={statistics} />
      </div>
    );
  }

  if (session && currentQuestion) {
    const letters = ['A', 'B', 'C', 'D', 'E'];
    const notesOpen = notesOpenQuestionId === currentQuestion.id;
    const displayElapsedSeconds =
      sessionTiming.baseSeconds +
      (sessionTiming.runningSince !== null
        ? Math.max(0, (nowTick - sessionTiming.runningSince) / 1000)
        : 0);
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <span className="flex items-center gap-2">
            <svg
              viewBox="0 0 48 48"
              className="heartbeat h-8 w-8 flex-none"
              aria-hidden="true"
            >
              <path
                d="M24 42S6 30 6 17.5C6 10.6 11.4 6 17.5 6c3 0 5.4 1.4 6.5 3.4C25.1 7.4 27.5 6 30.5 6 36.6 6 42 10.6 42 17.5 42 30 24 42 24 42z"
                fill="var(--accent)"
              />
              <polyline
                points="10,23 17,23 20,16 24,29 27,23 38,23"
                fill="none"
                stroke="#fff"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-display text-xl font-extrabold tracking-[-0.01em] text-[var(--text)]">
              Pulso
            </span>
          </span>
          <span className="min-w-0 text-sm text-[var(--muted)]">
            <span className="font-semibold text-[var(--text)]">
              {session.kind === 'guided_day'
                ? 'Sessão do dia'
                : (session.name ?? 'Sessão de questões')}
            </span>
            {preferences.showCounter && (
              <span className="tnum">
                {' '}
                · Questão {Math.min(currentIndex + 1, session.totalQuestions)} de{' '}
                {session.totalQuestions} · {session.answeredCount} respondidas
              </span>
            )}
          </span>
          <span className="flex-1" />
          {preferences.pomodoroEnabled && !paused && (
            <PomodoroChip
              focusMinutes={preferences.pomodoroFocusMinutes}
              breakMinutes={preferences.pomodoroBreakMinutes}
            />
          )}
          {preferences.showTimer && (
            <span className="tnum flex items-center gap-1.5 text-sm text-[var(--muted)]">
              <ClockIcon size={16} />
              {formatDuration(displayElapsedSeconds)}
            </span>
          )}
          {!paused && (
            <Button
              variant={notesOpen ? 'primary' : 'secondary'}
              size="sm"
              onClick={() =>
                setNotesOpenQuestionId(notesOpen ? null : currentQuestion.id)
              }
              aria-expanded={notesOpen}
            >
              <NoteIcon size={15} />
              Anotar
              {currentQuestion.notes.length > 0
                ? ` (${currentQuestion.notes.length})`
                : ''}
            </Button>
          )}
          <button
            type="button"
            aria-label="Configurações da sessão"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((open) => !open)}
            className={
              settingsOpen
                ? 'grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[var(--accent-strong)] text-[var(--accent-contrast)]'
                : 'grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]'
            }
          >
            <SettingsIcon size={18} />
          </button>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => void leaveSession()}
          >
            ← Sair
          </Button>
        </div>
        {settingsOpen && (
          <SessionSettingsPanel
            preferences={preferences}
            onChange={updatePreferences}
            themeMode={themeMode}
            onThemeModeChange={updateThemeMode}
            onOpenNotes={() => setNotesOpenQuestionId(currentQuestion.id)}
            gamepadName={gamepadName}
          />
        )}
        <div className="h-[7px] overflow-hidden rounded-full bg-[var(--canvas)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-[var(--duration-base)]"
            style={{
              width: `${session.totalQuestions > 0 ? (session.answeredCount / session.totalQuestions) * 100 : 0}%`,
            }}
          />
        </div>

        {session.guided && session.guided.missingSubjects.length > 0 && (
          <p className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-xs leading-relaxed text-[var(--muted)]">
            Sem questões no acervo para:{' '}
            {session.guided.missingSubjects
              .map((subject) => subject.subjectName)
              .join(', ')}
            . A sessão ficou menor e esses assuntos continuam pendentes no plano.
          </p>
        )}

        {paused ? (
          <Card className="flex flex-col items-center gap-5 p-8 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--accent-soft)]">
              <PauseIcon size={28} className="text-[var(--accent)]" />
            </span>
            <div className="flex flex-col gap-1.5">
              <span className="text-xl font-bold">Sessão pausada</span>
              <p className="text-sm text-[var(--muted)]">
                O cronômetro está parado. Você pode continuar agora ou sair e retomar depois
                em Questões em andamento, exatamente de onde parou.
              </p>
            </div>
            <div className="grid w-full max-w-md grid-cols-3 gap-3">
              <div className="flex flex-col gap-1 rounded-[var(--radius-md)] bg-[var(--surface-2)] px-3 py-4">
                <span className="tnum text-lg font-bold">
                  {session.answeredCount} de {session.totalQuestions}
                </span>
                <span className="text-xs text-[var(--muted)]">questões feitas</span>
              </div>
              <div className="flex flex-col gap-1 rounded-[var(--radius-md)] bg-[var(--surface-2)] px-3 py-4">
                <span className="tnum text-lg font-bold">
                  {formatDuration(session.elapsedSeconds)}
                </span>
                <span className="text-xs text-[var(--muted)]">tempo total</span>
              </div>
              <div className="flex flex-col gap-1 rounded-[var(--radius-md)] bg-[var(--surface-2)] px-3 py-4">
                <span className="tnum text-lg font-bold">
                  {session.answeredCount > 0
                    ? formatDuration(session.averageSecondsPerQuestion)
                    : '—'}
                </span>
                <span className="text-xs text-[var(--muted)]">média por questão</span>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="lg" disabled={busy} onClick={() => void resumeFromPause()}>
                <PlayIcon size={17} />
                Continuar de onde parei
              </Button>
              <Button variant="secondary" size="lg" disabled={busy} onClick={leaveToBuilder}>
                Voltar para Questões
              </Button>
            </div>
            {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
          </Card>
        ) : (
        <Card className="flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-[var(--muted)]">
              {currentQuestion.subjectPath}
              {currentQuestion.subjectPath ? ' › ' : ''}
              {currentQuestion.subjectName}
            </span>
          </div>
          <p
            className="leading-relaxed"
            style={{ fontSize: `${0.9375 * preferences.fontScale}rem` }}
            onMouseUp={(event) => captureSelection(event.currentTarget, 'statement', null)}
            onTouchEnd={(event) => captureSelection(event.currentTarget, 'statement', null)}
          >
            <HighlightedText
              text={currentQuestion.statement}
              highlights={currentQuestion.highlights.filter(
                (highlight) => highlight.field === 'statement',
              )}
              onHighlightClick={(highlightId) => void deleteHighlight(highlightId)}
            />
          </p>
          {preferences.highlightEnabled && (
            <p className="flex items-center gap-1.5 text-xs text-[var(--faint)]">
              <HighlighterIcon size={14} />
              Selecione um trecho do enunciado ou de uma alternativa para marcar com cor.
              Clique numa marcação para removê-la.
            </p>
          )}
          <div className="flex flex-col gap-2">
            {currentQuestion.alternatives.map((alternative, index) => {
              const isChosen = chosen === index;
              const isCut = feedback === null && cutAlternatives.has(index);
              const isCorrect = feedback !== null && feedback.acceptedAlternatives.includes(index);
              const isWrongChoice =
                feedback !== null &&
                isChosen &&
                !feedback.correct &&
                currentQuestion.status !== 'annulled';
              return (
                <div key={index} className="flex items-stretch gap-2">
                <button
                  type="button"
                  data-alternative=""
                  aria-disabled={busy || feedback !== null || isCut}
                  onClick={() => {
                    if (busy || feedback !== null || isCut) return;
                    if (Date.now() < suppressAlternativeClickUntilRef.current) return;
                    setChosen(index);
                  }}
                  aria-pressed={isChosen}
                  style={{ fontSize: `${0.875 * preferences.fontScale}rem` }}
                  className={
                    isCorrect
                      ? 'flex flex-1 items-start gap-3 rounded-[10px] border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-3 text-left text-sm font-medium'
                      : isWrongChoice
                        ? 'flex flex-1 items-start gap-3 rounded-[10px] border border-[var(--danger)] bg-[var(--danger-soft)] px-3.5 py-3 text-left text-sm font-medium'
                        : isCut
                          ? 'flex flex-1 items-start gap-3 rounded-[10px] border border-[var(--border)] px-3.5 py-3 text-left text-sm text-[var(--muted)]'
                          : isChosen
                            ? 'flex flex-1 items-start gap-3 rounded-[10px] border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-3 text-left text-sm font-medium cursor-pointer'
                            : 'flex flex-1 items-start gap-3 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-3 text-left text-sm cursor-pointer transition-colors hover:bg-[var(--surface-2)]'
                  }
                >
                  <span className="grid h-6 w-6 flex-none place-items-center rounded-full border border-current text-xs font-bold">
                    {letters[index]}
                  </span>
                  <span
                    className={isCut ? 'flex-1 leading-relaxed line-through' : 'flex-1 leading-relaxed'}
                    onMouseUp={(event) =>
                      captureSelection(event.currentTarget, 'alternative', index)
                    }
                    onTouchEnd={(event) =>
                      captureSelection(event.currentTarget, 'alternative', index)
                    }
                  >
                    <HighlightedText
                      text={alternative}
                      highlights={currentQuestion.highlights.filter(
                        (highlight) =>
                          highlight.field === 'alternative' &&
                          highlight.alternativeIndex === index,
                      )}
                      onHighlightClick={(highlightId) =>
                        void deleteHighlight(highlightId)
                      }
                    />
                  </span>
                  {isCorrect && <CheckIcon size={18} strokeWidth={3} className="text-[var(--accent)]" />}
                  {isWrongChoice && <XIcon size={18} strokeWidth={3} className="text-[var(--danger)]" />}
                </button>
                {feedback === null && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleCut(index)}
                    aria-pressed={isCut}
                    aria-label={
                      isCut
                        ? `Restaurar alternativa ${letters[index]}`
                        : `Cortar alternativa ${letters[index]}`
                    }
                    title={isCut ? 'Restaurar alternativa' : 'Cortar alternativa'}
                    className={
                      isCut
                        ? 'grid w-11 flex-none cursor-pointer place-items-center rounded-[10px] border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] transition-colors focus-visible:outline-none focus-visible:shadow-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50'
                        : 'grid w-11 flex-none cursor-pointer place-items-center rounded-[10px] border border-[var(--border-strong)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50'
                    }
                  >
                    <ScissorsIcon size={18} />
                  </button>
                )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
            <span className="w-full text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--faint)]">
              Fonte da questão
            </span>
            {currentQuestion.source === 'example' ? (
              <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
                Questão de exemplo
              </span>
            ) : (
              <>
                {currentQuestion.process && (
                  <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
                    Processo{' '}
                    <b className="text-[var(--accent-text)]">{currentQuestion.process}</b>
                  </span>
                )}
                {currentQuestion.institution &&
                  currentQuestion.institution !== currentQuestion.process && (
                  <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
                    Instituição{' '}
                    <b className="text-[var(--accent-text)]">
                      {currentQuestion.institution}
                    </b>
                  </span>
                )}
                {currentQuestion.board && (
                  <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
                    Banca <b className="text-[var(--accent-text)]">{currentQuestion.board}</b>
                  </span>
                )}
                {currentQuestion.year && (
                  <span className="tnum rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
                    Ano <b className="text-[var(--accent-text)]">{currentQuestion.year}</b>
                  </span>
                )}
                <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
                  {currentQuestion.examType}
                </span>
                {currentQuestion.answerKey === 'preliminary' && (
                  <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--muted)]">
                    Gabarito preliminar
                  </span>
                )}
                {STATUS_LABEL[currentQuestion.status] && (
                  <span className="rounded-full border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-1 text-xs font-semibold text-[var(--danger-text)]">
                    {STATUS_LABEL[currentQuestion.status]}
                  </span>
                )}
              </>
            )}
          </div>

          {feedback === null ? (
            <Button disabled={busy || chosen === null} onClick={() => void answer()}>
              Responder
            </Button>
          ) : (
            <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
              <p
                className={
                  currentQuestion.status === 'annulled'
                    ? 'text-sm font-bold text-[var(--muted)]'
                    : feedback.correct
                      ? 'text-sm font-bold text-[var(--accent-text)]'
                      : 'text-sm font-bold text-[var(--danger)]'
                }
              >
                {currentQuestion.status === 'annulled'
                  ? 'Questão anulada ou excluída do cálculo.'
                  : feedback.correct
                    ? 'Você acertou.'
                    : 'Você errou.'}
              </p>
              <QuestionCommentary
                commentary={feedback.commentary}
                comment={feedback.comment}
                acceptedAlternatives={feedback.acceptedAlternatives}
                chosenAlternative={chosen}
                answerKey={feedback.answerKey}
                status={currentQuestion.status}
              />
              {currentQuestion.status === 'annulled' ? (
                <div>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void registerMetacognition('correct')}
                  >
                    Seguir
                  </Button>
                </div>
              ) : (
                <>
                  <p className="text-sm font-semibold">Como foi essa resposta?</p>
                  <div className="flex flex-wrap gap-2">
                    {feedback.correct ? (
                      <>
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void registerMetacognition('correct')}
                        >
                          Acertei
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void registerMetacognition('guessed')}
                        >
                          Chutei
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void registerMetacognition('wrong')}
                        >
                          Errei
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void registerMetacognition('guessed')}
                        >
                          Chutei
                        </Button>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-[var(--muted)]">
                    Errei volta em {PROVISIONAL_REVIEW_INTERVAL_CONFIG.wrongDays} dias e Chutei em{' '}
                    {PROVISIONAL_REVIEW_INTERVAL_CONFIG.guessedDays} dias. Acertei segue a
                    cadência do assunto.
                  </p>
                </>
              )}
            </div>
          )}
          {notesOpen && (
            <div className="border-t border-[var(--border)] pt-4">
              <QuestionNotes
                notes={currentQuestion.notes}
                onCreate={createNote}
                onUpdate={updateNote}
                onDelete={deleteNote}
              />
              <p className="mt-3 text-xs text-[var(--muted)]">
                Suas anotações ficam salvas em Minhas anotações pessoais, junto com esta
                questão.
              </p>
            </div>
          )}
          {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
        </Card>
        )}
        {pendingHighlight && pendingHighlight.questionId === currentQuestion.id && !paused && (
          <div
            data-highlight-picker
            className="fixed z-40 flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-2 shadow-[var(--shadow-3)]"
            style={{ top: pendingHighlight.top, left: pendingHighlight.left }}
            role="toolbar"
            aria-label="Marcar trecho selecionado"
          >
            <HighlighterIcon size={16} className="text-[var(--muted)]" />
            {HIGHLIGHT_COLORS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-label={`Marcar de ${label.toLowerCase()}`}
                title={label}
                className="h-6 w-6 cursor-pointer rounded-full border border-[var(--border-strong)] transition-transform hover:scale-110"
                style={{ backgroundColor: HIGHLIGHT_DOT[value] }}
                onMouseDown={(event) => {
                  event.preventDefault();
                  void createHighlight(value);
                }}
              />
            ))}
            <button
              type="button"
              aria-label="Cancelar marcação"
              className="grid h-6 w-6 cursor-pointer place-items-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)]"
              onMouseDown={(event) => {
                event.preventDefault();
                setPendingHighlight(null);
              }}
            >
              <XIcon size={14} />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-[-0.02em]">
          <LibraryIcon size={26} className="text-[var(--accent)]" /> Questões
        </h1>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Faça questões dentro do Pulso: ele registra acertos, erros e assuntos sozinho e
          monta suas revisões espaçadas a partir disso.
          {filters && filters.exampleQuestions > 0 && filters.totalQuestions === filters.exampleQuestions
            ? ' Por enquanto o banco tem questões de exemplo para você testar o fluxo.'
            : ''}
        </p>
      </header>

      {ongoingSessions.length > 0 && (
        <Card className="flex flex-col gap-3 p-5">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <PlayIcon size={17} className="text-[var(--accent)]" />
            Questões em andamento
          </span>
          <ul className="flex flex-col gap-2">
            {ongoingSessions.map((ongoing) => (
              <li
                key={ongoing.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-md)] border border-[var(--border)] px-4 py-3"
              >
                {ongoing.kind === 'guided_day' ? (
                  <span className="rounded-full bg-[var(--accent-strong)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-contrast)]">
                    Sessão do dia
                  </span>
                ) : (
                  <span className="text-sm font-semibold text-[var(--text)]">
                    {ongoing.name ?? 'Sessão de questões'}
                  </span>
                )}
                <span
                  className={
                    ongoing.status === 'paused'
                      ? 'rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-semibold text-[var(--muted)]'
                      : 'rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)]'
                  }
                >
                  {ongoing.status === 'paused' ? 'Pausada' : 'Em andamento'}
                </span>
                <span className="tnum text-sm font-medium">
                  {ongoing.answeredCount} de {ongoing.totalQuestions} questões
                </span>
                <span className="tnum flex items-center gap-1.5 text-sm text-[var(--muted)]">
                  <ClockIcon size={15} />
                  {formatDuration(ongoing.elapsedSeconds)}
                  {ongoing.answeredCount > 0
                    ? ` · média ${formatDuration(ongoing.averageSecondsPerQuestion)}`
                    : ''}
                </span>
                <span className="text-xs text-[var(--faint)]">
                  última atividade {formatLastActivity(ongoing.lastActivityAt)}
                </span>
                <span className="flex-1" />
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void continueSession(ongoing.id)}
                >
                  <PlayIcon size={14} />
                  Continuar
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="flex flex-col gap-4 p-5">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Nome do bloco
          <input
            type="text"
            value={blockName}
            maxLength={80}
            onChange={(e) => setBlockName(e.target.value)}
            placeholder="Ex.: Pediatria — semana 12 (opcional)"
            className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-normal text-[var(--text)] outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
          />
        </label>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm font-semibold">Assuntos</span>
          {selectedSubjects.size > 0 && (
            <button
              type="button"
              onClick={() => setSelectedSubjects(new Set())}
              className="cursor-pointer text-xs font-semibold text-[var(--accent-text)] hover:underline"
            >
              Limpar seleção
            </button>
          )}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Busque um assunto… (ex.: meningite)"
          className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
        />
        <p className="tnum text-xs leading-relaxed text-[var(--muted)]">
          Abra a grande área, depois a especialidade, e marque os assuntos — ou marque a área/especialidade inteira de uma vez. O
          número ao lado de cada um é quantas questões ele tem para você neste
          modo e com os filtros abaixo
          {selectionMode === 'new_only'
            ? ' (só novas)'
            : selectionMode === 'review_only'
              ? ' (só revisões)'
              : ' (novas + revisões)'}
          .
        </p>
        <div className="max-h-[32rem] overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] px-2 py-2">
          {subjectTree.length > 0 ? (
            <ul className="flex flex-col">
              {subjectTree.map((node) => (
                <SubjectTreeItem
                  key={node.id}
                  node={node}
                  depth={0}
                  expandedNodes={expandedNodes}
                  forceExpanded={search.trim().length > 0}
                  selectedSubjects={selectedSubjects}
                  availabilityBySubject={availabilityBySubject}
                  onToggleExpanded={toggleExpanded}
                  onToggleSubject={toggleSubject}
                  onToggleBranch={toggleBranch}
                />
              ))}
            </ul>
          ) : (
            <p className="px-2 py-3 text-sm text-[var(--muted)]">
              {search.trim()
                ? 'Nenhum assunto encontrado para essa busca.'
                : 'Nenhum assunto com questões disponíveis nestes filtros. Mostre os assuntos sem questões ou ajuste os filtros abaixo.'}
            </p>
          )}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--text)]">
          <input
            type="checkbox"
            checked={showEmptySubjects}
            onChange={(e) => setShowEmptySubjects(e.target.checked)}
            className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
          />
          Mostrar assuntos sem questões
          <span className="text-xs text-[var(--muted)]">
            (o acervo ainda está sendo coletado)
          </span>
        </label>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <span className="text-sm font-semibold">Filtros</span>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[var(--muted)]">
            Quais questões entram na sessão?
          </span>
          <div
            className="grid grid-cols-3 gap-1 rounded-[var(--radius-md)] bg-[var(--surface-2)] p-1"
            role="group"
            aria-label="Modo de questões"
          >
            {(
              [
                { value: 'new_only', label: 'Só novas', available: selectedAvailability.newQuestions },
                {
                  value: 'new_and_review',
                  label: 'Novas + revisões',
                  available: selectedAvailability.totalQuestions,
                },
                {
                  value: 'review_only',
                  label: 'Só revisões',
                  available: selectedAvailability.reviewQuestions,
                },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={selectionMode === option.value}
                onClick={() => setSelectionMode(option.value)}
                className={
                  selectionMode === option.value
                    ? 'tnum cursor-pointer rounded-[8px] bg-[var(--surface)] px-2 py-2 text-xs font-bold text-[var(--accent-text)] shadow-[var(--shadow-1)]'
                    : 'tnum cursor-pointer rounded-[8px] px-2 py-2 text-xs font-semibold text-[var(--muted)] transition-colors hover:text-[var(--text)]'
                }
              >
                {option.label}
                <span className="block text-[0.6875rem] font-medium opacity-80">
                  {option.available} disponíveis
                </span>
              </button>
            ))}
          </div>
          <p className="tnum text-xs text-[var(--muted)]">
            {selectedSubjects.size > 0
              ? `Nos assuntos escolhidos: ${availableForMode} questões neste modo (${selectedAvailability.newQuestions} novas + ${selectedAvailability.reviewQuestions} revisões${
                  selectedAvailability.dueReviewQuestions > 0
                    ? `, ${selectedAvailability.dueReviewQuestions} vencidas`
                    : ''
                }).`
              : 'Escolha ao menos um assunto acima para ver quantas questões entram no bloco.'}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--muted)]">
            Processo seletivo
            <select
              value={processFilter}
              onChange={(e) => setProcessFilter(e.target.value)}
              className="h-11 cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
            >
              <option value="">Todas</option>
              {(filters?.processes ?? []).map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--muted)]">
            Ano
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="h-11 cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
            >
              <option value="">Todos</option>
              {(filters?.years ?? []).map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--muted)]">
            Quantidade de questões
            <input
              type="number"
              min={1}
              max={Math.max(1, maximumQuantity)}
              value={effectiveQuantity}
              onChange={(e) => {
                setQuantityTouched(true);
                setQuantity(
                  Math.min(
                    Math.max(1, maximumQuantity),
                    Math.max(1, Number(e.target.value) || 1),
                  ),
                );
              }}
              className="tnum h-11 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
            />
          </label>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[var(--muted)]">
            Ordem das questões
          </span>
          <div
            className="grid grid-cols-2 gap-1 rounded-[var(--radius-md)] bg-[var(--surface-2)] p-1"
            role="group"
            aria-label="Ordem das questões"
          >
            {(
              [
                {
                  value: 'random',
                  label: 'Aleatório',
                  hint: 'Assuntos misturados, sorteados a cada questão',
                },
                {
                  value: 'sequential',
                  label: 'Contínuo',
                  hint: 'Um assunto inteiro, depois o próximo',
                },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={orderMode === option.value}
                onClick={() => setOrderMode(option.value)}
                className={
                  orderMode === option.value
                    ? 'cursor-pointer rounded-[8px] bg-[var(--accent-strong)] px-3 py-2.5 text-left text-[var(--accent-contrast)] shadow-[var(--shadow-1)]'
                    : 'cursor-pointer rounded-[8px] px-3 py-2.5 text-left text-[var(--muted)] transition-colors hover:text-[var(--text)]'
                }
              >
                <span className="block text-sm font-bold">{option.label}</span>
                <span className="block text-xs opacity-90">{option.hint}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--border)] px-4 py-3">
          <span>
            <span className="block text-sm font-semibold text-[var(--text)]">
              Não utilizar questões anuladas
            </span>
            <span className="mt-0.5 block text-xs text-[var(--muted)]">
              Questões anuladas pela banca ficam fora do bloco.
            </span>
          </span>
          <Toggle
            checked={excludeAnnulled}
            onCheckedChange={setExcludeAnnulled}
            label="Não utilizar questões anuladas"
          />
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={includeOutdated}
              onChange={(e) => setIncludeOutdated(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
            />
            Incluir desatualizadas
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={includeProblematic}
              onChange={(e) => setIncludeProblematic(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
            />
            Incluir problemáticas
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={excludePreliminary}
              onChange={(e) => setExcludePreliminary(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
            />
            Excluir gabarito preliminar
          </label>
        </div>
        <p className="text-xs text-[var(--muted)]">
          Desatualizadas e problemáticas ficam fora por padrão. Sem mexer na
          quantidade, a sessão usa todas as questões do bloco
          {availableForMode > 100
            ? ' (sessões de até 100 questões por vez)'
            : ''}
          .
        </p>
      </Card>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-4 shadow-[var(--shadow-2)]">
        <div className="flex flex-col">
          <span className="tnum text-2xl font-extrabold leading-none text-[var(--accent-text)]">
            {availableForMode}
          </span>
          <span className="tnum mt-1 text-xs font-semibold text-[var(--muted)]">
            {selectedSubjects.size === 0
              ? 'nenhum assunto escolhido'
              : `${availableForMode === 1 ? 'questão' : 'questões'} no bloco · ${selectedSubjects.size} ${
                  selectedSubjects.size === 1 ? 'assunto' : 'assuntos'
                }`}
          </span>
        </div>
        {availableForMode > 0 && effectiveQuantity < availableForMode && (
          <span className="tnum text-xs text-[var(--muted)]">
            sessão de {effectiveQuantity} questões
          </span>
        )}
        <span className="flex-1" />
        <Button
          size="lg"
          disabled={busy || availableForMode === 0 || selectedSubjects.size === 0}
          onClick={() => void startSession()}
        >
          {busy ? 'Criando sessão…' : 'Começar sessão'}
        </Button>
        {error && <p className="w-full text-sm text-[var(--danger)]">{error}</p>}
      </div>

      <StatisticsCard statistics={statistics} />
    </div>
  );
}

function SubjectTreeItem({
  node,
  depth,
  expandedNodes,
  forceExpanded,
  selectedSubjects,
  availabilityBySubject,
  onToggleExpanded,
  onToggleSubject,
  onToggleBranch,
}: {
  node: SubjectTreeNode;
  depth: number;
  expandedNodes: ReadonlySet<string>;
  forceExpanded: boolean;
  selectedSubjects: ReadonlySet<string>;
  availabilityBySubject: ReadonlyMap<string, SubjectAvailability>;
  onToggleExpanded: (nodeId: string) => void;
  onToggleSubject: (subjectId: string) => void;
  onToggleBranch: (node: SubjectTreeNode) => void;
}) {
  const indent = { paddingLeft: `${0.5 + depth * 1.25}rem` };
  if (node.isSubject) {
    const selected = selectedSubjects.has(node.id);
    const availability = availabilityBySubject.get(node.id);
    const disabled = node.questionCount === 0 && !selected;
    return (
      <li>
        <label
          style={indent}
          className={
            selected
              ? 'flex items-center gap-2.5 rounded-[8px] bg-[var(--accent-soft)] py-2 pr-2 text-sm'
              : disabled
                ? 'flex items-center gap-2.5 rounded-[8px] py-2 pr-2 text-sm text-[var(--muted)]'
                : 'flex cursor-pointer items-center gap-2.5 rounded-[8px] py-2 pr-2 text-sm transition-colors hover:bg-[var(--surface-2)]'
          }
        >
          <input
            type="checkbox"
            checked={selected}
            disabled={disabled}
            onChange={() => onToggleSubject(node.id)}
            className="h-4 w-4 flex-none cursor-pointer accent-[var(--accent)] disabled:cursor-not-allowed"
          />
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-[var(--text)]">{node.name}</span>
            {availability && (
              <span className="tnum block text-xs text-[var(--muted)]">
                {availability.newQuestions} novas · {availability.reviewQuestions}{' '}
                revisões
                {availability.dueReviewQuestions > 0
                  ? ` (${availability.dueReviewQuestions} vencidas)`
                  : ''}
              </span>
            )}
          </span>
          <span
            className={
              selected
                ? 'tnum flex-none rounded-full bg-[var(--accent-strong)] px-2.5 py-0.5 text-xs font-bold text-[var(--accent-contrast)]'
                : 'tnum flex-none rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-bold text-[var(--text)]'
            }
          >
            {node.questionCount}
          </span>
        </label>
      </li>
    );
  }
  const expanded = forceExpanded || expandedNodes.has(node.id);
  const hasSelected = node.selectedSubjectCount > 0;
  const selectableSubjectIds = collectSubjectIds(node, true);
  const allSelected =
    selectableSubjectIds.length > 0 &&
    selectableSubjectIds.every((subjectId) => selectedSubjects.has(subjectId));
  const partiallySelected = hasSelected && !allSelected;
  return (
    <li>
      <div
        style={indent}
        className="flex items-center gap-2 rounded-[8px] py-2 pr-2 transition-colors hover:bg-[var(--surface-2)]"
      >
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Fechar' : 'Abrir'} ${node.name}`}
          onClick={() => onToggleExpanded(node.id)}
          className="grid h-6 w-6 flex-none cursor-pointer place-items-center rounded-full text-[0.625rem] text-[var(--muted)]"
        >
          <span
            aria-hidden="true"
            className={
              expanded
                ? 'transition-transform duration-[var(--duration-base)] rotate-90'
                : 'transition-transform duration-[var(--duration-base)]'
            }
          >
            ▶
          </span>
        </button>
        <input
          type="checkbox"
          checked={allSelected}
          disabled={selectableSubjectIds.length === 0}
          ref={(element) => {
            if (element) element.indeterminate = partiallySelected;
          }}
          onChange={() => onToggleBranch(node)}
          aria-label={`Selecionar todos os assuntos de ${node.name} com questões`}
          className="h-4 w-4 flex-none cursor-pointer accent-[var(--accent)] disabled:cursor-not-allowed"
        />
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => onToggleExpanded(node.id)}
          className={
            depth === 0
              ? 'min-w-0 flex-1 cursor-pointer text-left text-[0.9375rem] font-bold text-[var(--text)]'
              : 'min-w-0 flex-1 cursor-pointer text-left text-sm font-semibold text-[var(--text)]'
          }
        >
          {node.name}
        </button>
        <span
          className={
            hasSelected
              ? 'tnum flex-none rounded-full bg-[var(--accent-strong)] px-2.5 py-0.5 text-xs font-bold text-[var(--accent-contrast)]'
              : 'tnum flex-none rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-bold text-[var(--text)]'
          }
        >
          {hasSelected
            ? `${node.selectedQuestionCount} de ${node.questionCount}`
            : node.questionCount}
        </span>
      </div>
      {expanded && (
        <ul className="flex flex-col">
          {node.children.map((child) => (
            <SubjectTreeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              expandedNodes={expandedNodes}
              forceExpanded={forceExpanded}
              selectedSubjects={selectedSubjects}
              availabilityBySubject={availabilityBySubject}
              onToggleExpanded={onToggleExpanded}
              onToggleSubject={onToggleSubject}
              onToggleBranch={onToggleBranch}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function StatisticsCard({ statistics }: { statistics: Statistics | null }) {
  if (!statistics || statistics.totalAttempted === 0) return null;
  const accuracy = Math.round((statistics.totalCorrect / statistics.totalAttempted) * 100);
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold">Seu desempenho nas questões</span>
        <span className="tnum text-sm text-[var(--muted)]">
          {statistics.totalCorrect}/{statistics.totalAttempted} acertos ({accuracy}%)
        </span>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">
            Por assunto
          </span>
          <ul className="flex flex-col gap-1.5">
            {statistics.bySubject.slice(0, 8).map((bucket) => (
              <li key={bucket.key} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">{bucket.label}</span>
                <span className="tnum flex-none text-[var(--muted)]">
                  {bucket.correct}/{bucket.attempted} · {Math.round(bucket.accuracy * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">
            Por processo
          </span>
          <ul className="flex flex-col gap-1.5">
            {statistics.byProcess.slice(0, 8).map((bucket) => (
              <li key={bucket.key} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">{bucket.label}</span>
                <span className="tnum flex-none text-[var(--muted)]">
                  {bucket.correct}/{bucket.attempted} · {Math.round(bucket.accuracy * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
