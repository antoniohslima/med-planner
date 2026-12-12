'use client';

import { Badge } from './Badge';
import { cn } from './cn';

export interface GalleryAchievementView {
  id: string;
  category: string;
  difficulty: string;
  description: string;
  future: boolean;
  unlocked: boolean;
  title: string | null;
  art: string | null;
  current: number;
  target: number;
  unlockedAt: string | null;
  highlighted: boolean;
}

export interface ProfileEmblemView {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  art: string;
  viewerCurrent: number;
  viewerTarget: number;
  viewerUnlocked: boolean;
}

const difficultyTone: Record<string, 'success' | 'accent' | 'warning' | 'danger'> = {
  Fácil: 'success',
  Média: 'accent',
  Difícil: 'warning',
  Lendária: 'danger',
};

export function DifficultyBadge({ difficulty }: { difficulty: string }) {
  return <Badge tone={difficultyTone[difficulty] ?? 'accent'}>{difficulty}</Badge>;
}

export function EmblemArt({
  art,
  title,
  className,
}: {
  art: string | null;
  title: string | null;
  className?: string;
}) {
  if (!art) {
    return (
      <div
        aria-label="Emblema secreto"
        className={cn(
          'grid aspect-square w-full place-items-center bg-[var(--surface-2)]',
          className,
        )}
        style={{
          clipPath: 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)',
        }}
      >
        <span className="text-4xl font-extrabold text-[var(--muted)]">?</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={art}
      alt={title ? `Emblema ${title}` : 'Emblema conquistado'}
      loading="lazy"
      className={cn('aspect-square w-full object-cover', className)}
    />
  );
}

export function AchievementProgressBar({
  current,
  target,
}: {
  current: number;
  target: number;
}) {
  const percent = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  return (
    <div>
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface-2)]"
      >
        <div
          className="h-full rounded-full bg-[var(--accent)]"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="tnum mt-1.5 text-xs text-[var(--muted)]">
        {target > 0
          ? `${current.toLocaleString('pt-BR')} de ${target.toLocaleString('pt-BR')}`
          : 'Ainda sem questões neste escopo'}
      </p>
    </div>
  );
}
