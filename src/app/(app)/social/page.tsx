'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cn } from '@/components/ui/cn';
import { ApiClientError, apiGet, apiSend } from '@/lib/api-client';

type Relationship = 'none' | 'pending_sent' | 'pending_received' | 'friends';

interface PersonCard {
  userId: string;
  displayName: string;
  school: string | null;
  specialty: string | null;
  unlockedCount: number | null;
  relationship: Relationship;
}

interface SocialView {
  friends: PersonCard[];
  received: PersonCard[];
  sent: PersonCard[];
}

type Tab = 'amigos' | 'buscar' | 'convites';
type Action = 'request' | 'accept' | 'decline' | 'cancel' | 'remove';

const TABS: { id: Tab; label: string }[] = [
  { id: 'amigos', label: 'Amigos' },
  { id: 'buscar', label: 'Buscar aluno' },
  { id: 'convites', label: 'Convites' },
];

function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}

function subtitle(person: PersonCard): string {
  const parts = [person.specialty, person.school].filter(Boolean);
  if (person.unlockedCount !== null) {
    parts.push(
      `${person.unlockedCount} ${person.unlockedCount === 1 ? 'emblema' : 'emblemas'}`,
    );
  }
  return parts.join(' · ') || 'Aluno do Pulso';
}

export default function SocialPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('amigos');
  const [social, setSocial] = useState<SocialView | null>(null);
  const [results, setResults] = useState<PersonCard[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    return apiGet<SocialView>('/api/v1/social')
      .then((data) => setSocial(data))
      .catch((caught) => {
        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push('/login');
          return;
        }
        setError('Não foi possível carregar sua rede de amigos.');
      });
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (tab !== 'buscar') return;
    const term = query.trim();
    if (term.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      apiGet<PersonCard[]>(`/api/v1/social/search?q=${encodeURIComponent(term)}`)
        .then((data) => {
          if (!cancelled) setResults(data);
        })
        .catch((caught) => {
          if (caught instanceof ApiClientError && caught.status === 401) {
            router.push('/login');
            return;
          }
          if (!cancelled) setError('Não foi possível buscar alunos agora.');
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tab, query, router]);

  async function act(action: Action, userId: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const view = await apiSend<SocialView>('/api/v1/social/requests', 'POST', {
        action,
        userId,
      });
      setSocial(view);
      setResults((current) =>
        current.map((person) =>
          person.userId === userId
            ? {
                ...person,
                relationship:
                  action === 'request'
                    ? 'pending_sent'
                    : action === 'accept'
                      ? 'friends'
                      : 'none',
              }
            : person,
        ),
      );
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.status === 401) {
        router.push('/login');
        return;
      }
      setError('Não foi possível concluir. Tente de novo.');
    } finally {
      setBusy(false);
    }
  }

  function personRow(person: PersonCard, actions: React.ReactNode) {
    return (
      <li
        key={person.userId}
        className="flex items-center gap-3 border-b border-[var(--border)] py-3.5 last:border-b-0"
      >
        <span className="grid h-11 w-11 flex-none place-items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-sm font-bold text-[var(--accent-text)]">
          {initials(person.displayName)}
        </span>
        <div className="min-w-0 flex-1">
          <Link
            href={`/perfil/${person.userId}`}
            className="block truncate text-[0.9375rem] font-bold text-[var(--text)] hover:text-[var(--accent-text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)] rounded-[6px]"
          >
            {person.displayName}
          </Link>
          <p className="truncate text-xs text-[var(--muted)]">{subtitle(person)}</p>
        </div>
        <div className="flex flex-none items-center gap-2">{actions}</div>
      </li>
    );
  }

  const pendingCount = social ? social.received.length : 0;

  return (
    <div className="w-full max-w-3xl">
      <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-[var(--text)]">
        Social
      </h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Encontre colegas, troque solicitações de amizade e veja os emblemas de quem
        estuda com você.
      </p>

      <div className="mt-5 flex gap-2" role="tablist" aria-label="Social">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            onClick={() => setTab(entry.id)}
            className={cn(
              'rounded-full border px-4 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
              tab === entry.id
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]',
            )}
          >
            {entry.label}
            {entry.id === 'convites' && pendingCount > 0 ? ` (${pendingCount})` : ''}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-[var(--radius-md)] border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger-text)]"
        >
          <p>{error}</p>
          {!social && (
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => { setError(null); void load(); }}>
              Tentar novamente
            </Button>
          )}
        </div>
      )}

      {!social && !error && (
        <p className="mt-8 text-sm text-[var(--muted)]">Carregando…</p>
      )}

      {social && tab === 'amigos' && (
        <section className="mt-4">
          {social.friends.length === 0 ? (
            <p className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-center text-sm text-[var(--muted)]">
              Você ainda não tem amigos no Pulso. Busque um colega pelo nome ou pela
              faculdade e envie a primeira solicitação.
            </p>
          ) : (
            <ul className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] px-4">
              {social.friends.map((person) =>
                personRow(
                  person,
                  <>
                    <Link
                      href={`/perfil/${person.userId}`}
                      className="rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3.5 py-2 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
                    >
                      Ver perfil
                    </Link>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => act('remove', person.userId)}
                    >
                      Desfazer
                    </Button>
                  </>,
                ),
              )}
            </ul>
          )}
        </section>
      )}

      {social && tab === 'buscar' && (
        <section className="mt-4">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nome ou faculdade…"
            aria-label="Buscar aluno por nome ou faculdade"
          />
          {query.trim().length >= 2 && results.length === 0 && (
            <p className="mt-4 text-sm text-[var(--muted)]">
              Nenhum aluno encontrado com esse nome ou faculdade.
            </p>
          )}
          {query.trim().length >= 2 && results.length > 0 && (
            <ul className="mt-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] px-4">
              {results.map((person) =>
                personRow(
                  person,
                  person.relationship === 'friends' ? (
                    <span className="text-sm font-semibold text-[var(--muted)]">
                      Amigos
                    </span>
                  ) : person.relationship === 'pending_sent' ? (
                    <span className="text-sm font-semibold text-[var(--muted)]">
                      Solicitação enviada
                    </span>
                  ) : person.relationship === 'pending_received' ? (
                    <Button disabled={busy} onClick={() => act('accept', person.userId)}>
                      Aceitar
                    </Button>
                  ) : (
                    <Button disabled={busy} onClick={() => act('request', person.userId)}>
                      Adicionar
                    </Button>
                  ),
                ),
              )}
            </ul>
          )}
        </section>
      )}

      {social && tab === 'convites' && (
        <section className="mt-4 flex flex-col gap-6">
          <div>
            <h2 className="text-sm font-extrabold uppercase tracking-[0.08em] text-[var(--muted)]">
              Recebidos
            </h2>
            {social.received.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--muted)]">
                Nenhuma solicitação esperando resposta.
              </p>
            ) : (
              <ul className="mt-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] px-4">
                {social.received.map((person) =>
                  personRow(
                    person,
                    <>
                      <Button disabled={busy} onClick={() => act('accept', person.userId)}>
                        Aceitar
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => act('decline', person.userId)}
                      >
                        Recusar
                      </Button>
                    </>,
                  ),
                )}
              </ul>
            )}
          </div>
          <div>
            <h2 className="text-sm font-extrabold uppercase tracking-[0.08em] text-[var(--muted)]">
              Enviados
            </h2>
            {social.sent.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--muted)]">
                Nenhuma solicitação enviada aguardando.
              </p>
            ) : (
              <ul className="mt-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] px-4">
                {social.sent.map((person) =>
                  personRow(
                    person,
                    <>
                      <span className="text-sm font-semibold text-[var(--muted)]">
                        Aguardando
                      </span>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => act('cancel', person.userId)}
                      >
                        Cancelar
                      </Button>
                    </>,
                  ),
                )}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
