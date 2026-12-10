import {
  toDesktopError,
  type AppearancePreferences,
  type DesktopErrorCode,
  type Theme,
} from '../../platform/contract';
import {
  applyTheme,
  observeSystemTheme,
  readSystemTheme,
  type EffectiveTheme,
} from '../../ui/theme';

const THEME_READ_TIMEOUT_MS = 1_500;

interface AppearanceIssue {
  operation: 'read' | 'write';
  code: DesktopErrorCode;
}

interface AppearanceSnapshot {
  choice: Theme;
  effective: EffectiveTheme;
  issue: AppearanceIssue | null;
  isSaving: boolean;
  isReading: boolean;
}

export type Appearance = Awaited<ReturnType<typeof createAppearance>>;

async function readTheme(preferences: AppearancePreferences): Promise<Theme> {
  let timer = 0;
  const deadline = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject({ code: 'timeout' }), THEME_READ_TIMEOUT_MS);
  });
  try {
    return await Promise.race([preferences.getTheme(), deadline]);
  } finally {
    window.clearTimeout(timer);
  }
}

export async function createAppearance(preferences: AppearancePreferences) {
  let confirmed: Theme = 'system';
  let readIssue: AppearanceIssue | null = null;
  try {
    confirmed = await readTheme(preferences);
  } catch (error) {
    readIssue = { operation: 'read', code: toDesktopError(error).code };
  }

  let snapshot: AppearanceSnapshot = {
    choice: confirmed,
    effective: confirmed === 'system' ? readSystemTheme() : confirmed,
    issue: readIssue,
    isSaving: false,
    isReading: false,
  };
  let pending: Theme | undefined;
  let failedChoice: Theme | undefined;
  let stopWatching: (() => void) | undefined;
  let stopExternal: (() => void) | undefined;
  let disposed = false;
  let composing = false;
  let pendingEffective: EffectiveTheme | undefined;
  const listeners = new Set<() => void>();

  function publish(changed: Partial<AppearanceSnapshot>) {
    snapshot = { ...snapshot, ...changed };
    for (const listener of listeners) listener();
  }

  function updateEffective(theme: EffectiveTheme) {
    if (disposed) return;
    if (composing) {
      pendingEffective = theme;
      return;
    }
    applyTheme(theme);
    if (snapshot.effective !== theme) publish({ effective: theme });
  }

  function applyChoice(choice: Theme) {
    if (choice === 'system') {
      stopWatching ??= observeSystemTheme(updateEffective);
    } else {
      stopWatching?.();
      stopWatching = undefined;
      updateEffective(choice);
    }
  }
  applyChoice(confirmed);

  void preferences
    .onThemeChange?.((choice) => {
      if (disposed || snapshot.isSaving) return;
      confirmed = choice;
      failedChoice = undefined;
      applyChoice(choice);
      publish({ choice, issue: null });
    })
    .then((stop) => {
      if (disposed) stop();
      else stopExternal = stop;
    })
    .catch(console.error);

  async function persistPending() {
    publish({ isSaving: true });
    // 写入在途时，只保留用户尚未写入的最后一次选择。
    while (!disposed && pending !== undefined) {
      const next = pending;
      pending = undefined;
      try {
        await preferences.setTheme(next);
        confirmed = next;
      } catch (error) {
        if (!disposed && pending === undefined) {
          failedChoice = next;
          applyChoice(confirmed);
          publish({
            choice: confirmed,
            issue: { operation: 'write', code: toDesktopError(error).code },
          });
        }
      }
    }
    if (!disposed) publish({ isSaving: false });
  }

  function select(choice: Theme) {
    if (disposed || snapshot.isReading || snapshot.issue?.code === 'recoveryIncompatible') return;
    failedChoice = undefined;
    pending = choice;
    applyChoice(choice);
    publish({ choice, issue: null });
    if (!snapshot.isSaving) void persistPending();
  }

  async function retry() {
    if (disposed || snapshot.isSaving || snapshot.isReading) return;
    if (
      snapshot.issue?.operation === 'write' &&
      snapshot.issue.code !== 'recoveryIncompatible' &&
      failedChoice !== undefined
    ) {
      select(failedChoice);
      return;
    }
    if (!snapshot.issue) return;

    publish({ isReading: true });
    try {
      const choice = await readTheme(preferences);
      if (disposed) return;
      confirmed = choice;
      applyChoice(confirmed);
      publish({ choice: confirmed, issue: null });
    } catch (error) {
      if (!disposed) publish({ issue: { operation: 'read', code: toDesktopError(error).code } });
    } finally {
      if (!disposed) publish({ isReading: false });
    }
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    select,
    retry,
    setComposing(active: boolean) {
      composing = active;
      if (!active && pendingEffective !== undefined) {
        const theme = pendingEffective;
        pendingEffective = undefined;
        updateEffective(theme);
      }
    },
    dispose() {
      disposed = true;
      pending = undefined;
      stopWatching?.();
      stopExternal?.();
      listeners.clear();
    },
  };
}
