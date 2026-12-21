import type { ReactNode } from 'react';

export interface QuestionCommentaryView {
  mainTheme: string | null;
  subtheme: string | null;
  specialty: string | null;
  correctExplanation: string;
  alternativeExplanations: (string | null)[];
  keyPoints: string | null;
  keyConcept: string | null;
  references: string | null;
  examUrl: string | null;
  answerKeyUrl: string | null;
}

export type QuestionAnswerKey = 'final' | 'preliminary';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function joinLetters(indexes: number[]): string {
  const letters = indexes.map((index) => LETTERS[index] ?? String(index + 1));
  if (letters.length <= 1) return letters.join('');
  return `${letters.slice(0, -1).join(', ')} e ${letters[letters.length - 1]}`;
}

function CommentarySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-[10px] border border-[var(--border)] px-3.5 py-2.5">
      <summary className="cursor-pointer text-sm font-semibold marker:text-[var(--faint)]">
        {title}
      </summary>
      <div className="mt-2 text-sm leading-relaxed break-words text-[var(--muted)] [overflow-wrap:anywhere]">
        {children}
      </div>
    </details>
  );
}

function safeHref(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function QuestionCommentary({
  commentary,
  comment,
  acceptedAlternatives,
  chosenAlternative,
  answerKey,
  status,
}: {
  commentary: QuestionCommentaryView | null;
  comment: string | null;
  acceptedAlternatives: number[];
  chosenAlternative: number | null;
  answerKey: QuestionAnswerKey;
  status?: 'valid' | 'annulled' | 'outdated' | 'problematic';
}) {
  const explanation = commentary?.correctExplanation ?? comment;
  const examHref = safeHref(commentary?.examUrl ?? null);
  const answerKeyHref = safeHref(commentary?.answerKeyUrl ?? null);
  const alternativeExplanations = commentary?.alternativeExplanations ?? [];
  return (
    <div className="flex flex-col gap-2.5">
      {status === 'annulled' && (
        <p className="rounded-[10px] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--muted)]">
          Anulada ou excluída do cálculo pela banca: não há gabarito valendo. Esta resposta não
          entra no seu desempenho, nos acertos da sessão nem no agendamento de revisões.
        </p>
      )}
      {answerKey === 'preliminary' && (
        <p className="rounded-[10px] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--muted)]">
          Gabarito preliminar oficial: o definitivo não foi localizado em fonte oficial. Pode
          haver alteração ou anulação após recursos.
        </p>
      )}
      {acceptedAlternatives.length > 1 && (
        <p className="text-xs font-medium text-[var(--accent-text)]">
          A banca aceitou mais de uma resposta: {joinLetters(acceptedAlternatives)}.
        </p>
      )}
      {commentary?.mainTheme && (
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--faint)]">
          {commentary.mainTheme}
        </p>
      )}
      {explanation && (
        <p className="whitespace-pre-line text-sm leading-relaxed break-words text-[var(--muted)] [overflow-wrap:anywhere]">
          {explanation}
        </p>
      )}
      {alternativeExplanations.some((item) => item !== null) && (
        <CommentarySection title="Comentário de cada alternativa">
          <ul className="flex flex-col gap-2">
            {alternativeExplanations.map((item, index) =>
              item === null ? null : (
                <li
                  key={index}
                  className={
                    index === chosenAlternative
                      ? 'flex gap-2 rounded-[8px] bg-[var(--surface-2)] p-2'
                      : 'flex gap-2 p-2'
                  }
                >
                  <span
                    className={
                      acceptedAlternatives.includes(index)
                        ? 'font-bold text-[var(--accent-text)]'
                        : 'font-bold text-[var(--faint)]'
                    }
                  >
                    {LETTERS[index]}
                    {acceptedAlternatives.includes(index) && (
                      <span aria-hidden="true"> ✓</span>
                    )}
                    {acceptedAlternatives.includes(index) && (
                      <span className="sr-only"> (gabarito)</span>
                    )}
                  </span>
                  <span className="whitespace-pre-line">{item}</span>
                </li>
              ),
            )}
          </ul>
        </CommentarySection>
      )}
      {commentary?.keyPoints && (
        <CommentarySection title="O que você precisa saber">
          <p className="whitespace-pre-line">{commentary.keyPoints}</p>
        </CommentarySection>
      )}
      {commentary?.keyConcept && (
        <CommentarySection title="Conceito-chave">
          <p className="whitespace-pre-line">{commentary.keyConcept}</p>
        </CommentarySection>
      )}
      {commentary?.references && (
        <CommentarySection title="Referências">
          <p className="whitespace-pre-line">{commentary.references}</p>
        </CommentarySection>
      )}
      {commentary && (
        <p className="text-xs text-[var(--faint)]">
          Comentário elaborado com apoio de IA e ainda em revisão médica. Na dúvida, confira as
          referências.
        </p>
      )}
      {(examHref || answerKeyHref) && (
        <p className="flex flex-wrap gap-3 text-xs">
          {examHref && (
            <a
              href={examHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent-text)] underline"
            >
              Prova original
            </a>
          )}
          {answerKeyHref && (
            <a
              href={answerKeyHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent-text)] underline"
            >
              Gabarito oficial
            </a>
          )}
        </p>
      )}
    </div>
  );
}
