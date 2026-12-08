export type EffectiveTheme = 'light' | 'dark';

const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';

export function readSystemTheme(): EffectiveTheme {
  return window.matchMedia?.(SYSTEM_DARK_QUERY).matches ? 'dark' : 'light';
}

export function applyTheme(theme: EffectiveTheme): void {
  document.documentElement.dataset.theme = theme;
}

export function observeSystemTheme(update: (theme: EffectiveTheme) => void): () => void {
  const media = window.matchMedia?.(SYSTEM_DARK_QUERY);
  const handleChange = (event: MediaQueryListEvent) => update(event.matches ? 'dark' : 'light');
  media?.addEventListener('change', handleChange);
  update(media?.matches ? 'dark' : 'light');
  return () => media?.removeEventListener('change', handleChange);
}
