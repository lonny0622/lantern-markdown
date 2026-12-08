import { invoke, isTauri } from '@tauri-apps/api/core';

import { isTheme, toDesktopError, type DesktopError, type DesktopHost } from '../contract';

export function hasTauriHost(): boolean {
  return isTauri();
}

async function invokeDesktop(command: string, args?: Record<string, unknown>): Promise<unknown> {
  try {
    return await invoke<unknown>(command, args);
  } catch (error) {
    throw toDesktopError(error);
  }
}

export function createTauriHost(): DesktopHost {
  return {
    appearance: {
      async getTheme() {
        const theme = await invokeDesktop('get_theme');
        if (!isTheme(theme)) {
          throw { code: 'hostUnavailable', retryAfterMs: null } satisfies DesktopError;
        }
        return theme;
      },
      async setTheme(theme) {
        await invokeDesktop('set_theme', { theme });
      },
    },
    async showWorkspace() {
      await invokeDesktop('show_workspace');
    },
  };
}
