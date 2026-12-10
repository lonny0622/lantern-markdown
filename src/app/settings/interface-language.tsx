import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DEFAULT_LOCALE, isLocale, type Locale } from '../../platform/contract';
import { Notice } from '../../ui/primitives';
import type { Localization } from '../localization';

const OPTIONS: Record<Locale, string> = { 'zh-CN': '简体中文', en: 'English' };

export function InterfaceLanguage({ localization }: { localization: Localization }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<'read' | 'write' | null>(
    localization.initialReadFailed ? 'read' : null,
  );

  async function select(locale: Locale) {
    setSaving(true);
    setError(null);
    try {
      await localization.select(locale);
    } catch {
      setError('write');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="interface-language">
      <label htmlFor={id}>{t('settings.language')}</label>
      <select
        id={id}
        className="text-input"
        value={i18n.resolvedLanguage ?? DEFAULT_LOCALE}
        disabled={saving}
        onChange={(event) => {
          const locale = event.currentTarget.value;
          if (isLocale(locale)) void select(locale);
        }}
      >
        {Object.entries(OPTIONS).map(([locale, name]) => (
          <option key={locale} value={locale} lang={locale}>
            {name}
          </option>
        ))}
      </select>
      {error && (
        <Notice kind="error">
          {t(error === 'read' ? 'settings.languageReadFailed' : 'settings.languageSaveFailed')}
        </Notice>
      )}
    </div>
  );
}
