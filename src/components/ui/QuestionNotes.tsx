'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { NoteIcon, PencilIcon, TrashIcon } from '@/components/ui/icons';

export interface PersonalNote {
  id: string;
  questionId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

function formatNoteDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function QuestionNotes({
  notes,
  onCreate,
  onUpdate,
  onDelete,
}: {
  notes: PersonalNote[];
  onCreate?: (body: string) => Promise<void>;
  onUpdate: (noteId: string, body: string) => Promise<void>;
  onDelete: (noteId: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>, failureMessage: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError(failureMessage);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {notes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {notes.map((note) => (
            <li
              key={note.id}
              className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3.5 py-3"
            >
              {editingId === note.id ? (
                <>
                  <textarea
                    value={editingBody}
                    onChange={(event) => setEditingBody(event.target.value)}
                    rows={3}
                    maxLength={5000}
                    autoFocus
                    className="w-full resize-y rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm leading-relaxed text-[var(--text)] outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={busy || editingBody.trim().length === 0}
                      onClick={() =>
                        void run(async () => {
                          await onUpdate(note.id, editingBody.trim());
                          setEditingId(null);
                        }, 'Não foi possível salvar a anotação.')
                      }
                    >
                      Salvar
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setEditingId(null)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{note.body}</p>
                  <div className="flex items-center gap-1">
                    <span className="tnum mr-auto text-xs text-[var(--muted)]">
                      {formatNoteDate(note.updatedAt)}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label="Editar anotação"
                      onClick={() => {
                        setEditingId(note.id);
                        setEditingBody(note.body);
                      }}
                    >
                      <PencilIcon size={15} />
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label="Apagar anotação"
                      onClick={() =>
                        void run(
                          () => onDelete(note.id),
                          'Não foi possível apagar a anotação.',
                        )
                      }
                    >
                      <TrashIcon size={15} />
                      Apagar
                    </Button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {onCreate && (
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)]">
            <NoteIcon size={15} />
            Nova anotação sobre esta questão
          </label>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={5000}
            placeholder="Escreva um post-it para você: o detalhe que confundiu, a pegadinha, o que revisar…"
            className="w-full resize-y rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm leading-relaxed outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
          />
          <div>
            <Button
              size="sm"
              disabled={busy || draft.trim().length === 0}
              onClick={() =>
                void run(async () => {
                  await onCreate(draft.trim());
                  setDraft('');
                }, 'Não foi possível salvar a anotação.')
              }
            >
              Salvar anotação
            </Button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  );
}
