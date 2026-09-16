export const DAILY_GOAL_MIN = 10;
export const DAILY_GOAL_MAX = 200;
export const DAILY_GOAL_STEP = 5;

export interface JourneyStage {
  value: string;
  label: string;
  description: string;
}

export const JOURNEY_STAGES: JourneyStage[] = [
  {
    value: 'exploring',
    label: 'Começando',
    description: 'Ainda montando a rotina de estudos.',
  },
  {
    value: 'dedicated',
    label: 'No ritmo',
    description: 'Estudando quase todos os dias.',
  },
  {
    value: 'final',
    label: 'Reta final',
    description: 'A prova está próxima.',
  },
];

export const TIMEZONES: { value: string; label: string }[] = [
  { value: 'America/Sao_Paulo', label: 'São Paulo (BRT)' },
  { value: 'America/Manaus', label: 'Manaus (AMT)' },
  { value: 'America/New_York', label: 'Nova Iorque (ET)' },
  { value: 'Europe/Lisbon', label: 'Lisboa (WET)' },
  { value: 'Europe/London', label: 'Londres (GMT)' },
  { value: 'UTC', label: 'UTC' },
];

export interface AreaOption {
  id: string;
  name: string;
}

interface TreeNode {
  id: string;
  name: string;
  isSubject: boolean;
  children: TreeNode[];
}

/**
 * The main study areas: only the great areas (root nodes). Level-2 specialties
 * are hidden here to keep chip lists (onboarding "Foco", catalog filter) small
 * — a single grande área folds ~15 specialties behind one option.
 */
export function collectAreas(nodes: TreeNode[]): AreaOption[] {
  return nodes
    .filter((root) => !root.isSubject)
    .map((root) => ({ id: root.id, name: root.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
