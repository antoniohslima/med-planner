'use client';

import { useCallback, useEffect, useState } from 'react';

import { Card } from '@/components/ui/Card';
import { HighlightedText } from '@/components/ui/HighlightedText';
import { CheckIcon, NoteIcon, SearchIcon } from '@/components/ui/icons';
import {
  QuestionCommentary,
  type QuestionAnswerKey,
  type QuestionCommentaryView,
} from '@/components/ui/QuestionCommentary';
import { QuestionNotes, type PersonalNote } from '@/components/ui/QuestionNotes';
import { apiGet, apiSend } from '@/lib/api-client';
import type { HighlightColor } from '@/lib/highlight-segments';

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

interface AnnotatedQuestion {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectPath: string;
  statement: string;
  alternatives: string[];
  correctAlternative: number | null;
  process: string | null;
  institution: string | null;
  board: string | null;
  year: number | null;
  examType: 'R1' | 'R+';
  status: 'valid' | 'annulled' | 'outdated' | 'problematic';
  source: 'example' | 'imported';
  answered: boolean;
  acceptedAlternatives: number[];
  answerKey: QuestionAnswerKey;
  comment: string | null;
  commentary: QuestionCommentaryView | null;
  notes: PersonalNote[];
  highlights: QuestionHighlight[];
  lastNoteUpdatedAt: string;
}

const STATUS_LABEL: Record<AnnotatedQuestion['status'], string> = {
  valid: '',
  annulled: 'Anulada',
  outdated: 'Desatualizada',
  problematic: 'Problemática',
};

export default function PersonalNotesPage() {
  const [questions, setQuestions] = useState<AnnotatedQuestion[] | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (term: string) => {
    try {
      const query = term.trim() ? `?search=${encodeURIComponent(term.trim())}` : '';
      const data = await apiGet<{ questions: AnnotatedQuestion[] }>(
        `/api/v1/questions/notes${query}`,
      );
      setQuestions(data.questions);
      setError(null);
    } catch {
      setError('Não foi possível carregar suas anotações.');
    }
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => void load(search), search ? 300 : 0);
    return () => clearTimeout(timeout);
  }, [load, search]);

  function updateQuestion(
    questionId: string,
    change: (question: AnnotatedQuestion) => AnnotatedQuestion | null,
  ) {
    setQuestions((current) =>
      current
        ? current
            .map((question) => (question.id === questionId ? change(question) : question))
            .filter((question): question is AnnotatedQuestion => question !== null)
        : current,
    );
  }

  async function updateNote(questionId: string, noteId: string, body: string) {
    const data = await apiSend<{ note: PersonalNote }>(
      `/api/v1/questions/notes/${noteId}`,
      'PATCH',
      { body },
    );
    updateQuestion(questionId, (question) => ({
      ...question,
      notes: question.notes.map((note) => (note.id === noteId ? data.note : note)),
    }));
  }

  async function deleteNote(questionId: string, noteId: string) {
    await apiSend(`/api/v1/questions/notes/${noteId}`, 'DELETE');
    updateQuestion(questionId, (question) => {
      const notes = question.notes.filter((note) => note.id !== noteId);
      return notes.length === 0 ? null : { ...question, notes };
    });
  }

  async function deleteHighlight(questionId: string, highlightId: string) {
    try {
      await apiSend(`/api/v1/questions/highlights/${highlightId}`, 'DELETE');
      updateQuestion(questionId, (question) => ({
        ...question,
        highlights: question.highlights.filter(
          (highlight) => highlight.id !== highlightId,
        ),
      }));
    } catch {
      setError('Não foi possível remover a marcação.');
    }
  }

  const letters = ['A', 'B', 'C', 'D', 'E'];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-[-0.02em]">
          <NoteIcon size={26} className="text-[var(--accent)]" /> Minhas anotações pessoais
        </h1>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Os post-its que você escreveu durante as questões, junto com cada questão e as
          marcações de texto que você fez nela. Clique numa marcação para removê-la.
        </p>
      </header>

      <label className="relative block">
        <SearchIcon
          size={17}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]"
        />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por texto da anotação, assunto ou processo…"
          className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
        />
      </label>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      {questions !== null && questions.length === 0 && !error && (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--accent-soft)]">
            <NoteIcon size={28} className="text-[var(--accent)]" />
          </span>
          <span className="text-lg font-bold">
            {search.trim() ? 'Nada encontrado' : 'Nenhuma anotação ainda'}
          </span>
          <p className="max-w-md text-sm leading-relaxed text-[var(--muted)]">
            {search.trim()
              ? 'Nenhuma anotação combina com essa busca. Tente outra palavra, assunto ou processo.'
              : 'Durante uma sessão na aba Questões, toque em Anotar e escreva um post-it sobre a questão — a pegadinha, o detalhe que confundiu, o que revisar. Ele fica salvo aqui, junto com a questão.'}
          </p>
        </Card>
      )}

      {questions?.map((question) => (
        <Card key={question.id} className="flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-[var(--muted)]">
              {question.subjectPath}
              {question.subjectPath ? ' › ' : ''}
              {question.subjectName}
            </span>
            <span className="text-xs text-[var(--faint)]">
              {question.source === 'example'
                ? 'Questão de exemplo'
                : [
                    question.process,
                    question.institution !== question.process ? question.institution : null,
                    question.board,
                    question.year ? String(question.year) : null,
                    question.examType,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
              {STATUS_LABEL[question.status] ? ` · ${STATUS_LABEL[question.status]}` : ''}
              {question.source === 'example' ? ' · questão de exemplo' : ''}
            </span>
          </div>
          <p className="text-[0.9375rem] leading-relaxed">
            <HighlightedText
              text={question.statement}
              highlights={question.highlights.filter(
                (highlight) => highlight.field === 'statement',
              )}
              onHighlightClick={(highlightId) =>
                void deleteHighlight(question.id, highlightId)
              }
            />
          </p>
          <div className="flex flex-col gap-2">
            {question.alternatives.map((alternative, index) => {
              const isCorrect = question.acceptedAlternatives.includes(index);
              return (
                <div
                  key={index}
                  className={
                    isCorrect
                      ? 'flex items-start gap-3 rounded-[10px] border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-3 text-sm font-medium'
                      : 'flex items-start gap-3 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-3 text-sm'
                  }
                >
                  <span className="grid h-6 w-6 flex-none place-items-center rounded-full border border-current text-xs font-bold">
                    {letters[index]}
                  </span>
                  <span className="flex-1 leading-relaxed">
                    <HighlightedText
                      text={alternative}
                      highlights={question.highlights.filter(
                        (highlight) =>
                          highlight.field === 'alternative' &&
                          highlight.alternativeIndex === index,
                      )}
                      onHighlightClick={(highlightId) =>
                        void deleteHighlight(question.id, highlightId)
                      }
                    />
                  </span>
                  {isCorrect && (
                    <CheckIcon size={18} strokeWidth={3} className="text-[var(--accent)]" />
                  )}
                </div>
              );
            })}
          </div>
          {question.answered ? (
            <QuestionCommentary
              commentary={question.commentary}
              comment={question.comment}
              acceptedAlternatives={question.acceptedAlternatives}
              chosenAlternative={null}
              answerKey={question.answerKey}
              status={question.status}
            />
          ) : (
            <p className="text-sm text-[var(--muted)]">
              Responda a questão numa sessão para ver o gabarito e o comentário.
            </p>
          )}
          <div className="border-t border-[var(--border)] pt-4">
            <QuestionNotes
              notes={question.notes}
              onUpdate={(noteId, body) => updateNote(question.id, noteId, body)}
              onDelete={(noteId) => deleteNote(question.id, noteId)}
            />
          </div>
        </Card>
      ))}
    </div>
  );
}
