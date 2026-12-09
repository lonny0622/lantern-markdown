import { isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

import { isTheme, isWorkspaceCommand, type DesktopHost } from '../contract';
import { documentFiles } from './documents';
import { invalidResponse, invokeDesktop } from './invoke';
import { translationGateway } from './translation';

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
    translation: translationGateway,
    onMenuCommand: (listener) =>
      listen<unknown>('workspace-menu', ({ payload }) => {
        if (isWorkspaceCommand(payload)) listener(payload);
      }),
    async showWorkspace() {
      await invokeDesktop('show_workspace');
    },
  };
}
