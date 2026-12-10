import { listen } from '@tauri-apps/api/event';

import type { TranslationGateway, TranslationSettings } from '../contract';
import { invalidResponse, invokeDesktop } from './invoke';

function isSettings(value: unknown): value is TranslationSettings {
  return (
    typeof value === 'object' &&
    value !== null &&
    'baseUrl' in value &&
    typeof value.baseUrl === 'string' &&
    'model' in value &&
    typeof value.model === 'string' &&
    'targetLanguage' in value &&
    typeof value.targetLanguage === 'string' &&
    'version' in value &&
    typeof value.version === 'string' &&
    'hasCredential' in value &&
    typeof value.hasCredential === 'boolean' &&
    'credentialCleanupPending' in value &&
    typeof value.credentialCleanupPending === 'boolean'
  );
}

async function readSettings(command: string, args?: Record<string, unknown>) {
  const result = await invokeDesktop(command, args);
  if (!isSettings(result)) throw invalidResponse();
  return result;
}

export const translationGateway: TranslationGateway = {
  getSettings: () => readSettings('get_translation_settings'),
  onSettingsChange: (listener) =>
    listen<unknown>('translation-settings-changed', ({ payload }) => {
      if (isSettings(payload)) listener(payload);
    }),
  saveSettings: (input) => readSettings('save_translation_settings', { input }),
  async testSettings(input) {
    const result = await invokeDesktop('test_translation_settings', { input });
    if (
      typeof result !== 'object' ||
      result === null ||
      !('sample' in result) ||
      typeof result.sample !== 'string'
    )
      throw invalidResponse();
    return { sample: result.sample };
  },
  async translate(input) {
    const result = await invokeDesktop('translate', { input });
    if (
      typeof result !== 'object' ||
      result === null ||
      !('requestId' in result) ||
      result.requestId !== input.requestId ||
      !('translation' in result) ||
      typeof result.translation !== 'string'
    )
      throw invalidResponse();
    return { requestId: result.requestId, translation: result.translation };
  },
  async cancel(requestId) {
    await invokeDesktop('cancel_translation', { requestId });
  },
};
