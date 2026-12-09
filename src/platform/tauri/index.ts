import { isTauri } from '@tauri-apps/api/core';

import { isTheme, type DesktopHost } from '../contract';
import { documentFiles } from './documents';
import { invalidResponse, invokeDesktop } from './invoke';

export function hasTauriHost(): boolean {
  return isTauri();
}

export function createTauriHost(): DesktopHost {
  return {
    appearance: {
      async getTheme() {
        const theme = await invokeDesktop('get_theme');
        if (!isTheme(theme)) throw invalidResponse();
        return theme;
      },
      async setTheme(theme) {
        await invokeDesktop('set_theme', { theme });
      },
    },
    documents: documentFiles,
    async showWorkspace() {
      await invokeDesktop('show_workspace');
    },
  };
}
