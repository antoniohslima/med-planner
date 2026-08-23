export const DAILY_GOAL_MIN = 20;
export const DAILY_GOAL_MAX = 60;
export const DAILY_GOAL_STEP = 5;

export interface JourneyStage {
  value: string;
  label: string;
  description: string;
}

export const JOURNEY_STAGES: JourneyStage[] = [
  { value: 'exploring', label: 'Só explorando', description: 'Conhecendo o material.' },
  { value: 'dedicated', label: 'No ritmo', description: 'Estudando quase todos os dias.' },
  { value: 'final', label: 'Reta final', description: 'A prova está próxima.' },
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

/** The main study areas: the non-subject children directly under each root. */
export function collectAreas(nodes: TreeNode[]): AreaOption[] {
  const areas: AreaOption[] = [];
  for (const root of nodes) {
    for (const child of root.children) {
      if (!child.isSubject) areas.push({ id: child.id, name: child.name });
    }
  }
  return areas.sort((a, b) => a.name.localeCompare(b.name));
}
