import { createInstance, type ParseKeys } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { DEFAULT_LOCALE } from '../platform/contract';
import en from './locales/en.json';
import zhCN from './locales/zh-CN.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof zhCN };
    strictKeyChecks: true;
  }
}

export type MessageKey = ParseKeys;

export const i18n = createInstance();
export const i18nReady = i18n.use(initReactI18next).init({
  resources: { 'zh-CN': { translation: zhCN }, en: { translation: en } },
  lng: DEFAULT_LOCALE,
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: ['zh-CN', 'en'],
  initAsync: false,
  interpolation: { escapeValue: false },
});

export interface UiMessage {
  key: MessageKey;
  values?: Record<string, string | number | readonly string[]>;
  subject?: string;
}

export function message(key: MessageKey, values?: UiMessage['values']): UiMessage {
  return { key, values };
}

export function renderMessage(t: typeof i18n.t, { key, values, subject }: UiMessage): string {
  const text = values ? t(key, values) : t(key);
  return subject ? `${subject} · ${text}` : text;
}
