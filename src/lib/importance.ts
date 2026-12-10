/**
 * Single source of truth for rendering a subject's "Importância" tier in the UI.
 *
 * The catalog fonte (planilha `Guia de Incidência`) grades each assunto in one
 * of four tiers: Maior · Alta · Baixa · Menor. In the data model that turns
 * into an `incidence` value (4 · 3 · 2 · 1) plus a companion `weight` (5 · 4 ·
 * 3 · 2) used only for review cadence.
 *
 * The engine keeps reading `weight` and `incidence` directly, but the UI
 * collapses both back to the source tier so the user sees a single, familiar
 * signal.
 */
export type ImportanceTier = 'maior' | 'alta' | 'baixa' | 'menor';

/** Round-trip incidence (0–5) back to the tier the source assigned. */
export function importanceTier(incidence: number): ImportanceTier {
  if (!Number.isFinite(incidence) || incidence <= 0) return 'menor';
  if (incidence >= 3.5) return 'maior';
  if (incidence >= 2.5) return 'alta';
  if (incidence >= 1.5) return 'baixa';
  return 'menor';
}

export const IMPORTANCE_LABEL: Record<ImportanceTier, string> = {
  maior: 'Maior',
  alta: 'Alta',
  baixa: 'Baixa',
  menor: 'Menor',
};

export const IMPORTANCE_DESCRIPTION: Record<ImportanceTier, string> = {
  maior: 'Cai em quase toda prova',
  alta: 'Recorrente nas bancas',
  baixa: 'Aparece às vezes',
  menor: 'Raro em provas',
};

/** Tone tokens consumed by <Badge>. */
export type ImportanceTone = 'danger' | 'warning' | 'accent' | 'neutral';
export const IMPORTANCE_TONE: Record<ImportanceTier, ImportanceTone> = {
  maior: 'danger',
  alta: 'warning',
  baixa: 'accent',
  menor: 'neutral',
};

/** Numeric ranking used by sort functions (higher = more important). */
export const IMPORTANCE_ORDER: Record<ImportanceTier, number> = {
  maior: 4,
  alta: 3,
  baixa: 2,
  menor: 1,
};

/** Guia tier (1–4) → filled hearts on the 5-heart incidence scale. */
export const TIER_TO_HEARTS: Record<ImportanceTier, number> = {
  maior: 5,
  alta: 4,
  baixa: 2,
  menor: 1,
};

export function heartsForTier(tier: ImportanceTier): number {
  return TIER_TO_HEARTS[tier];
}

/** Inverse of the tier → weight/incidence mapping in the importer. */
export const TIER_TO_SIGNALS: Record<
  ImportanceTier,
  { weight: number; incidence: number }
> = {
  maior: { weight: 5, incidence: 4 },
  alta: { weight: 4, incidence: 3 },
  baixa: { weight: 3, incidence: 2 },
  menor: { weight: 2, incidence: 1 },
};
