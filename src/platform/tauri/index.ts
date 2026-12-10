import { isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';

import {
  isLocale,
  isSettingsPage,
  isTheme,
  isWorkspaceCommand,
  type DesktopHost,
} from '../contract';
import { documentFiles } from './documents';
import { invalidResponse, invokeDesktop } from './invoke';
import { translationGateway } from './translation';

export function hasTauriHost(): boolean {
  return isTauri();
}

export function createTauriHost(): DesktopHost {
  const isSettingsWindow = getCurrentWebview().label === 'settings';
  return {
    async copyText(text) {
      await invokeDesktop('copy_text', { text });
    },
    appearance: {
      async getTheme() {
        const theme = await invokeDesktop('get_theme');
        if (!isTheme(theme)) throw invalidResponse();
        return theme;
      },
      async setTheme(theme) {
        await invokeDesktop('set_theme', { theme });
      },
      onThemeChange: (listener) =>
        listen<unknown>('appearance-changed', ({ payload }) => {
          if (isTheme(payload)) listener(payload);
        }),
    },
    locale: {
      async getLocale() {
        const locale = await invokeDesktop('get_locale');
        if (!isLocale(locale)) throw invalidResponse();
        return locale;
      },
      async setLocale(locale) {
        await invokeDesktop('set_locale', { locale });
      },
      onLocaleChange: (listener) =>
        listen<unknown>('locale-changed', ({ payload }) => {
          if (isLocale(payload)) listener(payload);
        }),
    },
    settingsWindow: {
      isSettingsWindow,
      async open(page) {
        await invokeDesktop('open_settings', { page });
      },
      async readPage() {
        const page = await invokeDesktop('read_settings_page');
        if (!isSettingsPage(page)) throw invalidResponse();
        return page;
      },
      onPageChange: (listener) =>
        listen<unknown>('settings-page-changed', ({ payload }) => {
          if (isSettingsPage(payload)) listener(payload);
        }),
      async show() {
        await invokeDesktop('show_settings');
      },
      async close() {
        await invokeDesktop('close_settings');
      },
    },
    titleBarOverlay: navigator.userAgent.includes('Macintosh'),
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
