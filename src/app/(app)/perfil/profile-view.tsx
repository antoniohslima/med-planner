'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import {
  AchievementProgressBar,
  DifficultyBadge,
  EmblemArt,
  type ProfileEmblemView,
} from '@/components/ui/AchievementEmblem';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cn } from '@/components/ui/cn';
import { Modal } from '@/components/ui/Modal';
import { ApiClientError, apiGet, apiSend } from '@/lib/api-client';

type Privacy = 'public' | 'friends' | 'private';

interface ProfileViewData {
  userId: string;
  displayName: string;
  storedDisplayName: string | null;
  isSelf: boolean;
  restricted: boolean;
  school: string | null;
  specialty: string | null;
  memberSince: string | null;
  privacy: Privacy | null;
  unlockedCount: number;
  highlights: ProfileEmblemView[];
}

const PRIVACY_OPTIONS: { id: Privacy; label: string; description: string }[] = [
  {
    id: 'public',
    label: 'Público',
    description: 'Qualquer aluno do Pulso pode ver seu perfil e seus emblemas.',
  },
  {
    id: 'friends',
    label: 'Somente amigos',
    description:
      'Só quem você aceitou como amigo vê seu perfil completo. Para os outros, aparece só seu nome e faculdade na busca.',
  },
  {
    id: 'private',
    label: 'Privado',
    description: 'Ninguém vê seu perfil e você não aparece na busca de alunos.',
  },
];

function memberSinceLabel(iso: string): string {
  const label = new Intl.DateTimeFormat('pt-BR', {
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
  return `No Pulso desde ${label.replace('.', '')}`;
}

export function ProfileView({ endpoint }: { endpoint: string }) {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileViewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ProfileEmblemView | null>(null);
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [schoolInput, setSchoolInput] = useState('');
  const [privacyInput, setPrivacyInput] = useState<Privacy>('friends');
  const [savingSettings, setSavingSettings] = useState(false);

  const load = useCallback(() => {
    return apiGet<ProfileViewData>(endpoint)
      .then((data) => setProfile(data))
      .catch((caught) => {
        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push('/login');
          return;
        }
        setError(
          caught instanceof ApiClientError && caught.status === 404
            ? 'Perfil não encontrado.'
            : 'Não foi possível carregar o perfil agora.',
        );
      });
  }, [endpoint, router]);

  useEffect(() => {
    void load();
  }, [load]);

  function openEditor() {
    if (!profile) return;
    setNameInput(profile.storedDisplayName ?? '');
    setSchoolInput(profile.school ?? '');
    setPrivacyInput(profile.privacy ?? 'friends');
    setEditing(true);
  }

  async function saveSettings() {
    setSavingSettings(true);
    try {
      await apiSend('/api/v1/profile/settings', 'PUT', {
        displayName: nameInput.trim() || null,
        school: schoolInput.trim() || null,
        privacy: privacyInput,
      });
      const data = await apiGet<ProfileViewData>(endpoint);
      setProfile(data);
      setEditing(false);
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.status === 401) {
        router.push('/login');
        return;
      }
      setError('Não foi possível salvar as configurações do perfil.');
    } finally {
      setSavingSettings(false);
    }
  }

  if (error && !profile) {
    return (
      <div
        role="alert"
        className="mt-10 rounded-[var(--radius-md)] border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger-text)]"
      >
        <p>{error}</p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => { setError(null); void load(); }}>
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (!profile) {
    return <p className="mt-10 text-sm text-[var(--muted)]">Carregando perfil…</p>;
  }

  const initials = profile.displayName
    .split(' ')
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();

  return (
    <div className="w-full max-w-3xl">
      <div className="flex flex-col items-center text-center">
        <span className="grid h-20 w-20 place-items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-2xl font-extrabold text-[var(--accent-text)]">
          {initials}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-[-0.02em] text-[var(--text)]">
          {profile.displayName}
        </h1>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {profile.specialty && <Badge tone="accent">{profile.specialty}</Badge>}
          {profile.school && <Badge>{profile.school}</Badge>}
          {profile.memberSince && <Badge>{memberSinceLabel(profile.memberSince)}</Badge>}
          {!profile.restricted && (
            <Badge>
              {profile.unlockedCount}{' '}
              {profile.unlockedCount === 1 ? 'emblema' : 'emblemas'}
            </Badge>
          )}
        </div>
        {profile.isSelf && !editing && (
          <Button variant="secondary" className="mt-4" onClick={openEditor}>
            Editar perfil e privacidade
          </Button>
        )}
      </div>

      {error && profile && (
        <p
          role="alert"
          className="mt-6 rounded-[var(--radius-md)] border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger-text)]"
        >
          {error}
        </p>
      )}

      {profile.isSelf && editing && (
        <section
          aria-label="Configurações do perfil"
          className="mt-6 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          <h2 className="text-base font-extrabold text-[var(--text)]">
            Perfil público
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            É o que outros alunos veem. E-mail, telefone e dados de pagamento nunca
            aparecem aqui.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[var(--text)]">
                Nome de exibição
              </span>
              <Input
                value={nameInput}
                maxLength={60}
                onChange={(event) => setNameInput(event.target.value)}
                placeholder="Como você quer ser chamado? Ex.: Pedro Luna"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[var(--text)]">
                Faculdade
              </span>
              <Input
                value={schoolInput}
                maxLength={80}
                onChange={(event) => setSchoolInput(event.target.value)}
                placeholder="Ex.: FPS — Recife"
              />
            </label>
          </div>
          <fieldset className="mt-5">
            <legend className="text-sm font-semibold text-[var(--text)]">
              Quem pode ver meu perfil
            </legend>
            <div className="mt-2 flex flex-col gap-2">
              {PRIVACY_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={privacyInput === option.id}
                  onClick={() => setPrivacyInput(option.id)}
                  className={cn(
                    'rounded-[var(--radius-md)] border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
                    privacyInput === option.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-2)]',
                  )}
                >
                  <span className="block text-sm font-bold text-[var(--text)]">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-[var(--muted)]">
                    {option.description}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
          <div className="mt-5 flex gap-2">
            <Button disabled={savingSettings} onClick={saveSettings}>
              Salvar
            </Button>
            <Button
              variant="ghost"
              disabled={savingSettings}
              onClick={() => setEditing(false)}
            >
              Cancelar
            </Button>
          </div>
        </section>
      )}

      {profile.restricted && (
        <p className="mt-8 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-center text-sm leading-relaxed text-[var(--muted)]">
          Este perfil é visível somente para amigos. Envie uma solicitação de amizade
          na aba Social para ver os emblemas de {profile.displayName}.
        </p>
      )}

      {!profile.restricted && (
        <>
      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="text-sm font-extrabold uppercase tracking-[0.08em] text-[var(--muted)]">
          Emblemas em destaque
        </h2>
        {profile.isSelf && (
          <Link
            href="/conquistas"
            className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            Escolher destaques
          </Link>
        )}
      </div>

      <div className="mt-3 grid grid-cols-4 gap-3">
        {profile.highlights.map((emblem) => (
          <button
            key={emblem.id}
            type="button"
            onClick={() => setSelected(emblem)}
            aria-label={`Ver como conquistar ${emblem.title}`}
            className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-2 transition-[border-color,transform,box-shadow] duration-[var(--duration-fast)] hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-1)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            <EmblemArt art={emblem.art} title={emblem.title} className="rounded-[var(--radius-md)]" />
            <span className="mt-1.5 block truncate text-xs font-bold text-[var(--text)]">
              {emblem.title}
            </span>
          </button>
        ))}
        {Array.from({ length: Math.max(0, 8 - profile.highlights.length) }).map((_, index) => (
          <div
            key={index}
            aria-hidden
            className="grid aspect-square place-items-center rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--border)] text-xl text-[var(--muted)]"
          >
            +
          </div>
        ))}
      </div>

      {profile.highlights.length === 0 && (
        <p className="mt-4 text-center text-sm text-[var(--muted)]">
          {profile.isSelf
            ? 'Você ainda não destacou nenhum emblema. Conquiste e escolha até 8 para exibir aqui.'
            : 'Este aluno ainda não destacou emblemas.'}
        </p>
      )}

        </>
      )}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.title ?? 'Emblema'}
      >
        {selected && (
          <div className="text-center">
            <div className="mx-auto w-44">
              <EmblemArt art={selected.art} title={selected.title} className="rounded-[var(--radius-lg)]" />
            </div>
            <div className="mt-4 flex items-center justify-center gap-2">
              <DifficultyBadge difficulty={selected.difficulty} />
              {selected.viewerUnlocked && <Badge tone="success">Você já tem</Badge>}
            </div>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-[var(--muted)]">
              {selected.description}
            </p>
            {!profile.isSelf && (
              <div className="mx-auto mt-4 max-w-xs text-left">
                <p className="mb-1 text-xs font-semibold text-[var(--muted)]">Seu progresso</p>
                <AchievementProgressBar
                  current={selected.viewerCurrent}
                  target={selected.viewerTarget}
                />
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
