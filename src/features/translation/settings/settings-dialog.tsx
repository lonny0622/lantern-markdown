import { useEffect, useRef, useState, type FormEvent } from 'react';

import {
  toDesktopError,
  type DesktopError,
  type TranslationConfig,
  type TranslationGateway,
  type TranslationSettings,
  type TranslationSettingsInput,
} from '../../../platform/contract';
import { Button, Notice, TextInput } from '../../../ui/primitives';
import { describeTranslationError } from './messages';

import './settings.css';

interface Props {
  gateway: TranslationGateway;
  settings: TranslationSettings | null;
  error: DesktopError | null;
  retry(): void;
  onSave(settings: TranslationSettings): void;
  onClose(): void;
}

export function TranslationSettingsDialog({
  gateway,
  settings,
  error,
  retry,
  onSave,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [clearKey, setClearKey] = useState(false);
  const [config, setConfig] = useState<TranslationConfig>(() => ({
    baseUrl: settings?.baseUrl ?? '',
    model: settings?.model ?? '',
    targetLanguage: settings?.targetLanguage ?? '简体中文',
  }));
  const keyField = useRef<HTMLInputElement>(null);

  useEffect(() => dialog.current?.showModal(), []);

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
    setNotice(null);
    try {
      if (testing) {
        const result = await gateway.testSettings(input);
        setNotice({ text: `连接成功 · ${result.sample}` });
      } else {
        const saved = await gateway.saveSettings(input);
        if (keyField.current) keyField.current.value = '';
        setClearKey(false);
        setConfig(saved);
        onSave(saved);
        setNotice({ text: '翻译设置已保存。' });
      }
    } catch (reason) {
      setNotice({ text: describeTranslationError(toDesktopError(reason)), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      className="workspace-dialog translation-settings"
      ref={dialog}
      aria-labelledby="translation-settings-title"
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={onClose}
    >
      <h2 id="translation-settings-title">AI 翻译设置</h2>
      <p>开启段落双语后，当前文档的可翻译段落会发送至所配置的接口。测试连接使用固定样例。</p>
      {!settings ? (
        <Notice kind={error ? 'error' : 'info'}>
          {error ? describeTranslationError(error) : '正在读取翻译设置…'}
          {error && <Button onClick={retry}>重试</Button>}
        </Notice>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          <fieldset disabled={busy}>
            <label>
              <span>接口地址</span>
              <TextInput
                name="baseUrl"
                required
                value={config.baseUrl}
                placeholder="https://api.openai.com/v1"
                onChange={(event) => setConfig({ ...config, baseUrl: event.currentTarget.value })}
              />
            </label>
            <label>
              <span>模型</span>
              <TextInput
                name="model"
                required
                value={config.model}
                onChange={(event) => setConfig({ ...config, model: event.currentTarget.value })}
              />
            </label>
            <label>
              <span>目标语言</span>
              <TextInput
                name="targetLanguage"
                required
                value={config.targetLanguage}
                onChange={(event) =>
                  setConfig({ ...config, targetLanguage: event.currentTarget.value })
                }
              />
            </label>
            <label>
              <span>API Key</span>
              <TextInput
                name="apiKey"
                ref={keyField}
                type="password"
                autoComplete="new-password"
                disabled={clearKey}
                placeholder={settings.hasCredential ? '已关联钥匙串 · 留空保留' : '存入系统钥匙串'}
              />
            </label>
            {settings.hasCredential && (
              <label className="translation-settings__checkbox">
                <input
                  type="checkbox"
                  checked={clearKey}
                  onChange={(event) => setClearKey(event.currentTarget.checked)}
                />
                <span>移除已保存的 API Key</span>
              </label>
            )}
          </fieldset>
          {settings.credentialCleanupPending && (
            <Notice kind="error">有旧凭据等待清理。保存设置会重试。</Notice>
          )}
          <div className="document-decision__actions">
            <Button type="submit" value="test" disabled={busy}>
              测试连接
            </Button>
            <Button type="submit" value="save" variant="primary" disabled={busy}>
              保存设置
            </Button>
          </div>
        </form>
      )}
      <div aria-live="polite">
        {notice && <Notice kind={notice.error ? 'error' : 'info'}>{notice.text}</Notice>}
      </div>
      <Button disabled={busy} onClick={() => dialog.current?.close()}>
        完成
      </Button>
    </dialog>
  );
}
