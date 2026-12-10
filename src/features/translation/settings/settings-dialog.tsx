import { useTranslation } from 'react-i18next';
import { useRef, useState, type FormEvent } from 'react';

import { message, renderMessage, type UiMessage } from '../../../i18n';
import {
  toDesktopError,
  type DesktopError,
  type TranslationConfig,
  type TranslationGateway,
  type TranslationSettings,
  type TranslationSettingsInput,
} from '../../../platform/contract';
import { Button, Notice, TextInput } from '../../../ui/primitives';
import { DEFAULT_TARGET_LANGUAGE, LanguageSelect } from './language-select';
import { translationErrorMessage } from './messages';

import './settings.css';

interface Props {
  gateway: TranslationGateway;
  settings: TranslationSettings | null;
  error: DesktopError | null;
  retry(): void;
  onSave(settings: TranslationSettings): void;
  onBusyChange(busy: boolean): void;
}

export function TranslationSettingsPanel({
  gateway,
  settings,
  error,
  retry,
  onSave,
  onBusyChange,
}: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: UiMessage; error?: boolean } | null>(null);
  const [clearKey, setClearKey] = useState(false);
  const [config, setConfig] = useState<TranslationConfig>(() => ({
    baseUrl: settings?.baseUrl ?? '',
    model: settings?.model ?? '',
    targetLanguage: settings?.targetLanguage ?? DEFAULT_TARGET_LANGUAGE,
  }));
  const keyField = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter;
    await perform(button?.getAttribute('value') === 'test');
  }

  async function perform(testing: boolean) {
    if (busy) return;
    const secret = keyField.current?.value.trim() ?? '';
    const input: TranslationSettingsInput = {
      ...config,
      credential: clearKey
        ? { action: 'clear' }
        : secret
          ? { action: 'replace', secret }
          : { action: 'keep' },
    };
    setBusy(true);
    onBusyChange(true);
    setNotice(null);
    try {
      if (testing) {
        const result = await gateway.testSettings(input);
        setNotice({ text: message('translation.testSucceeded', { sample: result.sample }) });
      } else {
        const saved = await gateway.saveSettings(input);
        if (keyField.current) keyField.current.value = '';
        setClearKey(false);
        const { baseUrl, model, targetLanguage } = saved;
        setConfig({ baseUrl, model, targetLanguage });
        onSave(saved);
        setNotice({ text: message('translation.settingsSaved') });
      }
    } catch (reason) {
      setNotice({ text: translationErrorMessage(toDesktopError(reason)), error: true });
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <div className="translation-settings">
      <p>{t('translation.settingsHint')}</p>
      {!settings ? (
        <Notice kind={error ? 'error' : 'info'}>
          {error
            ? renderMessage(t, translationErrorMessage(error))
            : t('translation.settingsLoading')}
          {error && <Button onClick={retry}>{t('common.retry')}</Button>}
        </Notice>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          <fieldset disabled={busy}>
            <label className="translation-settings__endpoint">
              <span>{t('translation.endpoint')}</span>
              <TextInput
                name="baseUrl"
                required
                value={config.baseUrl}
                placeholder="https://api.openai.com/v1"
                onChange={(event) => setConfig({ ...config, baseUrl: event.currentTarget.value })}
              />
            </label>
            <label>
              <span>{t('translation.model')}</span>
              <TextInput
                name="model"
                required
                value={config.model}
                onChange={(event) => setConfig({ ...config, model: event.currentTarget.value })}
              />
            </label>
            <LanguageSelect
              language={config.targetLanguage}
              onChange={(targetLanguage) => setConfig({ ...config, targetLanguage })}
            />
            <label className="translation-settings__credential">
              <span>API Key</span>
              <TextInput
                name="apiKey"
                ref={keyField}
                type="password"
                autoComplete="new-password"
                disabled={clearKey}
                placeholder={
                  settings.hasCredential
                    ? t('translation.keepCredential')
                    : t('translation.storeCredential')
                }
              />
              <small>{t('translation.credentialHint')}</small>
            </label>
            {settings.hasCredential && (
              <label className="translation-settings__checkbox">
                <input
                  type="checkbox"
                  checked={clearKey}
                  onChange={(event) => setClearKey(event.currentTarget.checked)}
                />
                <span>{t('translation.removeCredential')}</span>
              </label>
            )}
          </fieldset>
          {settings.credentialCleanupPending && (
            <Notice kind="error">{t('translation.credentialCleanupPending')}</Notice>
          )}
          <div className="translation-settings__actions">
            <Button type="submit" value="test" disabled={busy}>
              {t('translation.testConnection')}
            </Button>
            <Button type="submit" value="save" variant="primary" disabled={busy}>
              {t('translation.saveSettings')}
            </Button>
          </div>
        </form>
      )}
      <div aria-live="polite">
        {notice && (
          <Notice kind={notice.error ? 'error' : 'info'}>{renderMessage(t, notice.text)}</Notice>
        )}
      </div>
    </div>
  );
}
