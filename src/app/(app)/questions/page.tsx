'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  CheckIcon,
  ClockIcon,
  LibraryIcon,
  PauseIcon,
  PlayIcon,
  XIcon,
} from '@/components/ui/icons';
import { ApiClientError, apiGet, apiSend } from '@/lib/api-client';

type Metacognition =
  | 'confident_correct'
  | 'lucky_correct'
  | 'concept_error'
  | 'distraction_error';

interface CatalogNode {
  id: string;
  name: string;
  isSubject: boolean;
  children: CatalogNode[];
}

interface SubjectOption {
  id: string;
  name: string;
  path: string;
}

interface QuestionView {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectPath: string;
  statement: string;
  alternatives: string[];
  institution: string;
  board: string | null;
  year: number | null;
  examType: 'R1' | 'R+';
  status: 'valid' | 'annulled' | 'outdated' | 'problematic';
  source: 'example' | 'imported';
  answered: boolean;
  chosenAlternative: number | null;
  correct: boolean | null;
  correctAlternative: number | null;
  comment: string | null;
  metacognition: Metacognition | null;
  nextReviewDay: string | null;
}

interface SessionView {
  id: string;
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

interface Filters {
  institutions: string[];
  years: number[];
  totalQuestions: number;
  exampleQuestions: number;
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
  byInstitution: StatisticsBucket[];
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

function flattenSubjects(nodes: CatalogNode[], trail: string[] = []): SubjectOption[] {  const options: SubjectOption[] = [];
  for (const node of nodes) {
    if (node.isSubject) {
      options.push({ id: node.id, name: node.name, path: trail.join(' › ') });
    } else {
      options.push(...flattenSubjects(node.children, [...trail, node.name]));
    }
  }
  return options;
}

export default function QuestionsPage() {
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [filters, setFilters] = useState<Filters | null>(null);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [search, setSearch] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<Set<string>>(new Set());
  const [institution, setInstitution] = useState('');
  const [year, setYear] = useState('');
  const [includeAnnulled, setIncludeAnnulled] = useState(false);
  const [includeOutdated, setIncludeOutdated] = useState(false);
  const [includeProblematic, setIncludeProblematic] = useState(false);
  const [quantity, setQuantity] = useState(10);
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
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    correctAlternative: number;
    comment: string | null;
    nextReviewDay: string | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        const [catalog, questionFilters] = await Promise.all([
          apiGet<{ nodes: CatalogNode[] }>('/api/v1/catalog'),
          apiGet<Filters>('/api/v1/questions/filters'),
        ]);
        setSubjects(flattenSubjects(catalog.nodes));
        setFilters(questionFilters);
      } catch {
        setError('Não foi possível carregar o banco de questões.');
      }
      await loadStatistics();
      await loadOngoingSessions();
    }
    void load();
  }, [loadStatistics, loadOngoingSessions]);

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

  const visibleSubjects = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = term
      ? subjects.filter(
          (subject) =>
            subject.name.toLowerCase().includes(term) ||
            subject.path.toLowerCase().includes(term),
        )
      : subjects;
    return filtered.slice(0, 60);
  }, [subjects, search]);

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
        institution: institution || null,
        year: year ? Number(year) : null,
        include_annulled: includeAnnulled,
        include_outdated: includeOutdated,
        include_problematic: includeProblematic,
        quantity,
      });
      setSession(data.session);
      syncSessionTiming(data.session);
      setPaused(false);
      setCurrentIndex(0);
      setChosen(null);
      setFeedback(null);
    } catch (e) {
      setError(
        e instanceof ApiClientError && e.status === 422
          ? 'Nenhuma questão encontrada com esses filtros. Tente ampliar a seleção.'
          : 'Não foi possível criar a sessão de questões.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function continueSession(sessionId: string) {
    setBusy(true);
    setError(null);
    try {
      const data = await apiSend<{ session: SessionView }>(
        `/api/v1/questions/sessions/${sessionId}/resume`,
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
          correctAlternative: current.correctAlternative ?? 0,
          comment: current.comment,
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
  }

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
    setSession(null);
    setPaused(false);
    setCurrentIndex(0);
    setChosen(null);
    setFeedback(null);
    setSessionTiming({ baseSeconds: 0, runningSince: null });
    void loadOngoingSessions();
  }

  const currentQuestion = session?.questions[currentIndex] ?? null;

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
        correctAlternative: number;
        comment: string | null;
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
                !current.questions[currentIndex]?.answered && result.correct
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
                      comment: result.comment,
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
          <span className="text-xl font-bold">Sessão concluída</span>
          <p className="tnum text-sm text-[var(--muted)]">
            {session.correctCount} de {session.totalQuestions} acertos ({accuracy}%). As
            questões que não foram acerto com segurança voltam em 7 dias no seu plano.
          </p>
          <p className="tnum flex items-center gap-1.5 text-sm text-[var(--muted)]">
            <ClockIcon size={16} />
            Tempo total {formatDuration(session.elapsedSeconds)} · média de{' '}
            {formatDuration(session.averageSecondsPerQuestion)} por questão
          </p>
          <Button onClick={leaveToBuilder}>Criar outra sessão</Button>
        </Card>
        <StatisticsCard statistics={statistics} />
      </div>
    );
  }

  if (session && currentQuestion) {
    const letters = ['A', 'B', 'C', 'D', 'E'];
    const displayElapsedSeconds =
      sessionTiming.baseSeconds +
      (sessionTiming.runningSince !== null
        ? Math.max(0, (nowTick - sessionTiming.runningSince) / 1000)
        : 0);
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-[-0.02em]">
            <LibraryIcon size={26} className="text-[var(--accent)]" /> Questões
          </h1>
          <div className="flex items-center gap-3">
            <span className="tnum flex items-center gap-1.5 text-sm text-[var(--muted)]">
              <ClockIcon size={16} />
              {formatDuration(displayElapsedSeconds)}
            </span>
            <span className="tnum text-sm text-[var(--muted)]">
              {session.answeredCount} de {session.totalQuestions} respondidas
            </span>
            {!paused && (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void pauseSession()}
              >
                <PauseIcon size={15} />
                Pausar
              </Button>
            )}
          </div>
        </div>
        <div className="h-[7px] overflow-hidden rounded-full bg-[var(--canvas)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-[var(--duration-base)]"
            style={{
              width: `${session.totalQuestions > 0 ? (session.answeredCount / session.totalQuestions) * 100 : 0}%`,
            }}
          />
        </div>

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
            <span className="text-xs text-[var(--faint)]">
              {currentQuestion.institution}
              {currentQuestion.board ? ` · ${currentQuestion.board}` : ''}
              {currentQuestion.year ? ` · ${currentQuestion.year}` : ''} ·{' '}
              {currentQuestion.examType}
              {STATUS_LABEL[currentQuestion.status]
                ? ` · ${STATUS_LABEL[currentQuestion.status]}`
                : ''}
              {currentQuestion.source === 'example' ? ' · questão de exemplo' : ''}
            </span>
          </div>
          <p className="text-[0.9375rem] leading-relaxed">{currentQuestion.statement}</p>
          <div className="flex flex-col gap-2">
            {currentQuestion.alternatives.map((alternative, index) => {
              const isChosen = chosen === index;
              const isCorrect = feedback !== null && feedback.correctAlternative === index;
              const isWrongChoice = feedback !== null && isChosen && !feedback.correct;
              return (
                <button
                  key={index}
                  type="button"
                  disabled={busy || feedback !== null}
                  onClick={() => setChosen(index)}
                  aria-pressed={isChosen}
                  className={
                    isCorrect
                      ? 'flex items-start gap-3 rounded-[10px] border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-3 text-left text-sm font-medium'
                      : isWrongChoice
                        ? 'flex items-start gap-3 rounded-[10px] border border-[var(--danger)] bg-[var(--danger-soft)] px-3.5 py-3 text-left text-sm font-medium'
                        : isChosen
                          ? 'flex items-start gap-3 rounded-[10px] border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-3 text-left text-sm font-medium cursor-pointer'
                          : 'flex items-start gap-3 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-3 text-left text-sm cursor-pointer transition-colors hover:bg-[var(--surface-2)]'
                  }
                >
                  <span className="grid h-6 w-6 flex-none place-items-center rounded-full border border-current text-xs font-bold">
                    {letters[index]}
                  </span>
                  <span className="flex-1 leading-relaxed">{alternative}</span>
                  {isCorrect && <CheckIcon size={18} strokeWidth={3} className="text-[var(--accent)]" />}
                  {isWrongChoice && <XIcon size={18} strokeWidth={3} className="text-[var(--danger)]" />}
                </button>
              );
            })}
          </div>

          {feedback === null ? (
            <Button disabled={busy || chosen === null} onClick={() => void answer()}>
              Responder
            </Button>
          ) : (
            <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
              <p
                className={
                  feedback.correct
                    ? 'text-sm font-bold text-[var(--accent-text)]'
                    : 'text-sm font-bold text-[var(--danger)]'
                }
              >
                {feedback.correct ? 'Você acertou.' : 'Você errou.'}
              </p>
              {feedback.comment && (
                <p className="text-sm leading-relaxed text-[var(--muted)]">{feedback.comment}</p>
              )}
              <p className="text-sm font-semibold">Como foi essa resposta?</p>
              <div className="flex flex-wrap gap-2">
                {feedback.correct ? (
                  <>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void registerMetacognition('confident_correct')}
                    >
                      Acertei com segurança
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void registerMetacognition('lucky_correct')}
                    >
                      Acertei por acaso
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void registerMetacognition('concept_error')}
                    >
                      Errei por conceito
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void registerMetacognition('distraction_error')}
                    >
                      Errei por distração
                    </Button>
                  </>
                )}
              </div>
              <p className="text-xs text-[var(--muted)]">
                Tudo que não for acerto com segurança volta em 7 dias no seu plano de revisões.
              </p>
            </div>
          )}
          {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
        </Card>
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
        <span className="text-sm font-semibold">Assuntos</span>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Busque um assunto… (vazio = todos)"
          className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
        />
        {selectedSubjects.size > 0 && (
          <p className="tnum text-xs text-[var(--muted)]">
            {selectedSubjects.size} assunto(s) selecionado(s)
          </p>
        )}
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {visibleSubjects.map((subject) => (
            <li key={subject.id}>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-[8px] px-2 py-1.5 text-sm transition-colors hover:bg-[var(--surface-2)]">
                <input
                  type="checkbox"
                  checked={selectedSubjects.has(subject.id)}
                  onChange={() => toggleSubject(subject.id)}
                  className="mt-0.5 h-4 w-4 flex-none cursor-pointer accent-[var(--accent)]"
                />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{subject.name}</span>
                  <span className="block truncate text-xs text-[var(--faint)]">{subject.path}</span>
                </span>
              </label>
            </li>
          ))}
          {visibleSubjects.length === 0 && (
            <li className="px-2 py-3 text-sm text-[var(--muted)]">
              Nenhum assunto encontrado.
            </li>
          )}
        </ul>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <span className="text-sm font-semibold">Filtros</span>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--muted)]">
            Instituição
            <select
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              className="h-11 cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
            >
              <option value="">Todas</option>
              {(filters?.institutions ?? []).map((entry) => (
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
              max={100}
              value={quantity}
              onChange={(e) =>
                setQuantity(Math.min(100, Math.max(1, Number(e.target.value) || 1)))
              }
              className="tnum h-11 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={includeAnnulled}
              onChange={(e) => setIncludeAnnulled(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
            />
            Incluir anuladas
          </label>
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
        </div>
        <p className="text-xs text-[var(--muted)]">
          Anuladas, desatualizadas e problemáticas ficam fora por padrão.
        </p>
        <Button size="lg" disabled={busy} onClick={() => void startSession()}>
          {busy ? 'Criando sessão…' : 'Começar sessão de questões'}
        </Button>
        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      </Card>

      <StatisticsCard statistics={statistics} />
    </div>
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
            Por instituição
          </span>
          <ul className="flex flex-col gap-1.5">
            {statistics.byInstitution.slice(0, 8).map((bucket) => (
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
