'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CheckIcon } from '@/components/ui/icons';
import { apiGet, apiSend } from '@/lib/api-client';

import { SettingsHeader, SettingsShell } from '../SettingsChrome';

interface MeResponse {
  user: { email: string; timezone: string | null };
  preferences: { reminderEnabled: boolean; reminderTime: string | null } | null;
}

interface GoalResponse {
  goal: {
    specialty: string | null;
    institutions: { name: string; sigla: string }[];
    examDate: string | null;
    configured: boolean;
  } | null;
}

interface SessionRow {
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  current: boolean;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export default function AccountPage() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [goal, setGoal] = useState<GoalResponse['goal']>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState(false);
  const [revoked, setRevoked] = useState<number | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [meData, goalData, sessionData] = await Promise.all([
          apiGet<MeResponse>('/api/v1/me'),
          apiGet<GoalResponse>('/api/v1/goal'),
          apiGet<{ sessions: SessionRow[] }>('/api/v1/me/sessions'),
        ]);
        setMe(meData);
        setGoal(goalData.goal);
        setSessions(sessionData.sessions);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function revokeOthers() {
    setRevoking(true);
    try {
      const result = await apiSend<{ revoked: number }>('/api/v1/me/sessions', 'DELETE');
      setRevoked(result.revoked);
      setSessions((current) => current.filter((s) => s.current));
    } finally {
      setRevoking(false);
    }
  }

  if (loading)
    return <div className="shimmer h-72 w-full max-w-[720px] rounded-[var(--radius-lg)]" />;

  const otherSessions = sessions.filter((s) => !s.current).length;

  return (
    <SettingsShell>
      <SettingsHeader
        title="Minha conta"
        subtitle="Dados pessoais, meta de especialidade, sessões ativas e avisos."
      />

      <Card className="flex flex-col gap-3 p-5">
        <h2 className="text-sm font-semibold">Dados pessoais</h2>
        <dl className="flex flex-col gap-2 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-[var(--muted)]">E-mail</dt>
            <dd className="font-medium">{me?.user.email ?? '—'}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-[var(--muted)]">Fuso horário</dt>
            <dd className="font-medium">{me?.user.timezone ?? 'America/Sao_Paulo'}</dd>
          </div>
        </dl>
        <p className="text-xs leading-relaxed text-[var(--muted)]">
          Nome completo e troca de e-mail entram numa próxima etapa. O fuso você ajusta em{' '}
          <Link href="/preferences/estudo" className="font-medium text-[var(--accent-text)] underline">
            Preferências de estudo
          </Link>
          .
        </p>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Meta de especialidade</h2>
          <Link
            href="/meta"
            className="text-sm font-medium text-[var(--accent-text)] underline focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            {goal?.configured ? 'Editar meta' : 'Configurar meta'}
          </Link>
        </div>
        {goal?.configured ? (
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-[var(--muted)]">Especialidade</dt>
              <dd className="font-medium">{goal.specialty ?? '—'}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-[var(--muted)]">Locais escolhidos</dt>
              <dd className="text-right font-medium">
                {goal.institutions.map((i) => i.sigla).join(' · ') || '—'}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-[var(--muted)]">Data da prova</dt>
              <dd className="font-medium">{formatDate(goal.examDate)}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            Você ainda não disse onde quer passar. Com a meta configurada, o Pulso orienta
            suas revisões pela incidência das bancas dos seus locais.
          </p>
        )}
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <h2 className="text-sm font-semibold">Sessões ativas</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {sessions.map((s, index) => (
            <li
              key={`${s.createdAt}-${index}`}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <span className="text-[var(--muted)]">
                {s.current ? 'Este aparelho' : 'Outro aparelho'} · desde{' '}
                {formatDate(s.createdAt)}
              </span>
              {s.current && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--success-text)]">
                  <CheckIcon size={14} strokeWidth={3} /> Sessão atual
                </span>
              )}
            </li>
          ))}
          {sessions.length === 0 && (
            <li className="text-[var(--muted)]">Nenhuma sessão ativa encontrada.</li>
          )}
        </ul>
        {otherSessions > 0 && (
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="sm" onClick={revokeOthers} disabled={revoking}>
              {revoking ? 'Encerrando…' : 'Encerrar as outras sessões'}
            </Button>
            <span className="text-xs text-[var(--muted)]">
              {otherSessions} {otherSessions === 1 ? 'outra sessão' : 'outras sessões'} serão
              desconectadas.
            </span>
          </div>
        )}
        {revoked !== null && (
          <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--success-text)]">
            <CheckIcon size={16} strokeWidth={3} /> {revoked}{' '}
            {revoked === 1 ? 'sessão encerrada' : 'sessões encerradas'}.
          </p>
        )}
      </Card>

      <Card className="flex flex-col gap-2 p-5">
        <h2 className="text-sm font-semibold">Avisos</h2>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          {me?.preferences?.reminderEnabled
            ? `Lembrete diário ligado${me.preferences.reminderTime ? ` às ${me.preferences.reminderTime}` : ''}.`
            : 'Lembrete diário desligado.'}{' '}
          Você muda isso em{' '}
          <Link href="/preferences/estudo" className="font-medium text-[var(--accent-text)] underline">
            Preferências de estudo
          </Link>
          .
        </p>
      </Card>
    </SettingsShell>
  );
}
