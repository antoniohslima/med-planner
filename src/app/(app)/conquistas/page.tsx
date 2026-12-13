'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import {
  AchievementProgressBar,
  DifficultyBadge,
  EmblemArt,
  type GalleryAchievementView,
} from '@/components/ui/AchievementEmblem';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/components/ui/cn';
import { ApiClientError, apiGet, apiSend } from '@/lib/api-client';

interface GalleryView {
  achievements: GalleryAchievementView[];
  unlockedCount: number;
  totalCount: number;
  highlights: string[];
}

const CATEGORIES = ['Grandes áreas', 'Especialidades', 'Marcos do caminho'];

export default function ConquistasPage() {
  const router = useRouter();
  const [gallery, setGallery] = useState<GalleryView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<GalleryAchievementView | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    return apiGet<GalleryView>('/api/v1/achievements')
      .then((data) => setGallery(data))
      .catch((caught) => {
        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push('/login');
          return;
        }
        setError('Não foi possível carregar suas conquistas.');
      });
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleHighlight(achievement: GalleryAchievementView) {
    if (!gallery || saving) return;
    const next = achievement.highlighted
      ? gallery.highlights.filter((id) => id !== achievement.id)
      : [...gallery.highlights, achievement.id];
    if (next.length > 8) {
      setError('Você pode destacar no máximo 8 emblemas no perfil.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await apiSend<GalleryView>('/api/v1/achievements/highlights', 'PUT', {
        achievementIds: next,
      });
      setGallery(updated);
      setSelected(
        updated.achievements.find((entry) => entry.id === achievement.id) ?? null,
      );
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.status === 401) {
        router.push('/login');
        return;
      }
      setError('Não foi possível salvar o destaque.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-[var(--text)]">
            Conquistas
          </h1>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-[var(--muted)]">
            Os emblemas que você ainda não conquistou ficam em segredo. Toque num emblema
            para ver a missão e quanto falta.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {gallery && (
            <Badge tone="accent">
              {gallery.unlockedCount} de {gallery.totalCount} conquistados
            </Badge>
          )}
          <Link
            href="/perfil"
            className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            Meu perfil
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-[var(--radius-md)] border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger-text)]"
        >
          <p>{error}</p>
          {!gallery && (
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => { setError(null); void load(); }}>
              Tentar novamente
            </Button>
          )}
        </div>
      )}

      {!gallery && !error && (
        <p className="mt-10 text-sm text-[var(--muted)]">Carregando emblemas…</p>
      )}

      {gallery &&
        CATEGORIES.map((category) => (
          <section key={category} className="mt-8">
            <h2 className="text-sm font-extrabold uppercase tracking-[0.08em] text-[var(--muted)]">
              {category}
            </h2>
            <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {gallery.achievements
                .filter((entry) => entry.category === category)
                .map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelected(entry)}
                    aria-label={
                      entry.unlocked
                        ? `Ver conquista ${entry.title}`
                        : 'Ver missão de emblema secreto'
                    }
                    className={cn(
                      'rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-3 text-left',
                      'transition-[border-color,transform,box-shadow] duration-[var(--duration-fast)]',
                      'hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-1)]',
                      'focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
                    )}
                  >
                    <EmblemArt art={entry.art} title={entry.title} className="rounded-[var(--radius-md)]" />
                    <span className="mt-2 block truncate text-[0.8125rem] font-bold text-[var(--text)]">
                      {entry.unlocked ? entry.title : '???'}
                    </span>
                    <span className="mt-1 block">
                      {entry.future ? (
                        <Badge>Em breve</Badge>
                      ) : entry.unlocked ? (
                        <Badge tone="success">Conquistado</Badge>
                      ) : (
                        <DifficultyBadge difficulty={entry.difficulty} />
                      )}
                    </span>
                    {!entry.unlocked && !entry.future && (
                      <span className="mt-2 block">
                        <AchievementProgressBar current={entry.current} target={entry.target} />
                      </span>
                    )}
                  </button>
                ))}
            </div>
          </section>
        ))}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.unlocked ? (selected.title ?? 'Conquista') : 'Emblema secreto'}
      >
        {selected && (
          <div className="text-center">
            <div className="mx-auto w-44">
              <EmblemArt
                art={selected.art}
                title={selected.title}
                className="rounded-[var(--radius-lg)]"
              />
            </div>
            <div className="mt-4 flex items-center justify-center gap-2">
              <DifficultyBadge difficulty={selected.difficulty} />
              {selected.future && <Badge>Em breve</Badge>}
              {selected.unlocked && <Badge tone="success">Conquistado</Badge>}
            </div>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-[var(--muted)]">
              {selected.description}
            </p>
            {selected.future ? (
              <p className="mt-3 text-sm text-[var(--muted)]">
                Esta conquista chega junto com a função correspondente.
              </p>
            ) : (
              <div className="mx-auto mt-4 max-w-xs text-left">
                <AchievementProgressBar current={selected.current} target={selected.target} />
              </div>
            )}
            {selected.unlocked && selected.unlockedAt && (
              <p className="mt-3 text-xs text-[var(--muted)]">
                Conquistado em{' '}
                {new Date(selected.unlockedAt).toLocaleDateString('pt-BR')}
              </p>
            )}
            {selected.unlocked && (
              <Button
                className="mt-5"
                variant={selected.highlighted ? 'secondary' : 'primary'}
                disabled={saving}
                onClick={() => void toggleHighlight(selected)}
              >
                {selected.highlighted
                  ? 'Remover do perfil'
                  : 'Destacar no meu perfil'}
              </Button>
            )}
            {selected.unlocked && gallery && (
              <p className="mt-2 text-xs text-[var(--muted)]">
                {gallery.highlights.length} de 8 emblemas em destaque
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
