const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

const ERROR_CODES = [
  'storageUnavailable',
  'preferencesDamaged',
  'recoveryIncompatible',
  'hostUnavailable',
  'timeout',
] as const;
export type DesktopErrorCode = (typeof ERROR_CODES)[number];

export interface DesktopError {
  code: DesktopErrorCode;
  retryAfterMs: number | null;
}

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme === value);
}

export function toDesktopError(value: unknown): DesktopError {
  if (typeof value === 'object' && value !== null && 'code' in value) {
    const code = ERROR_CODES.find((candidate) => candidate === value.code);
    if (code) {
      const delay = 'retryAfterMs' in value ? value.retryAfterMs : null;
      return {
        code,
        retryAfterMs:
          typeof delay === 'number' && Number.isFinite(delay) && delay >= 0 ? delay : null,
      };
    }
  }
  return { code: 'hostUnavailable', retryAfterMs: null };
}

export interface AppearancePreferences {
  getTheme(): Promise<Theme>;
  setTheme(theme: Theme): Promise<void>;
}

export interface DesktopHost {
  appearance: AppearancePreferences;
  showWorkspace(): Promise<void>;
}
