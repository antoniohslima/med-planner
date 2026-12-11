export type ThemeMode = 'auto' | 'light' | 'dark';

export type AccentId = 'coral' | 'sangue' | 'petroleo' | 'menta';

export const ACCENTS: { id: AccentId; label: string; swatch: string }[] = [
  { id: 'coral', label: 'Coral', swatch: '#f2545b' },
  { id: 'sangue', label: 'Vermelho-sangue', swatch: '#9b2226' },
  { id: 'petroleo', label: 'Azul-petróleo', swatch: '#0f5e63' },
  { id: 'menta', label: 'Verde-menta', swatch: '#1e9e6a' },
];

export const THEME_STORAGE_KEY = 'pulso-theme';
export const ACCENT_STORAGE_KEY = 'pulso-accent';

export function resolveTheme(mode: ThemeMode, now: Date): 'light' | 'dark' {
  if (mode !== 'auto') return mode;
  const hour = now.getHours();
  return hour >= 6 && hour < 18 ? 'light' : 'dark';
}

export function readStoredTheme(): { mode: ThemeMode; accent: AccentId } {
  if (typeof window === 'undefined') return { mode: 'auto', accent: 'coral' };
  const rawMode = window.localStorage.getItem(THEME_STORAGE_KEY);
  const rawAccent = window.localStorage.getItem(ACCENT_STORAGE_KEY);
  const mode: ThemeMode =
    rawMode === 'light' || rawMode === 'dark' || rawMode === 'auto' ? rawMode : 'auto';
  const accent: AccentId = ACCENTS.some((a) => a.id === rawAccent)
    ? (rawAccent as AccentId)
    : 'coral';
  return { mode, accent };
}

export function applyTheme(mode: ThemeMode, accent: AccentId, now = new Date()): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', resolveTheme(mode, now));
  root.setAttribute('data-accent', accent);
  window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  window.localStorage.setItem(ACCENT_STORAGE_KEY, accent);
}

export function themeInitScript(): string {
  return `(function(){try{var m=localStorage.getItem('${THEME_STORAGE_KEY}')||'auto';var a=localStorage.getItem('${ACCENT_STORAGE_KEY}')||'coral';var h=new Date().getHours();var t=m==='auto'?(h>=6&&h<18?'light':'dark'):m;document.documentElement.setAttribute('data-theme',t);document.documentElement.setAttribute('data-accent',a);}catch(e){}})();`;
}
