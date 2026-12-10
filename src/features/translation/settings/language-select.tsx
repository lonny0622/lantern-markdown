import { useTranslation } from 'react-i18next';
import { useId, useState } from 'react';

import { Icon, TextInput } from '../../../ui/primitives';

// 保留已保存的目标语言值，仅按界面语言改变显示名称。
const COMMON_LANGUAGES: ReadonlyMap<string, string> = new Map([
  ['简体中文', 'zh-Hans'],
  ['繁体中文', 'zh-Hant'],
  ['英语', 'en'],
  ['日语', 'ja'],
  ['韩语', 'ko'],
  ['法语', 'fr'],
  ['德语', 'de'],
  ['西班牙语', 'es'],
  ['葡萄牙语', 'pt'],
  ['巴西葡萄牙语', 'pt-BR'],
  ['意大利语', 'it'],
  ['俄语', 'ru'],
  ['乌克兰语', 'uk'],
  ['荷兰语', 'nl'],
  ['波兰语', 'pl'],
  ['土耳其语', 'tr'],
  ['阿拉伯语', 'ar'],
  ['希伯来语', 'he'],
  ['印地语', 'hi'],
  ['泰语', 'th'],
  ['越南语', 'vi'],
  ['印度尼西亚语', 'id'],
  ['马来语', 'ms'],
  ['瑞典语', 'sv'],
  ['希腊语', 'el'],
]);

export const DEFAULT_TARGET_LANGUAGE = '简体中文';

export function displayTranslationLanguage(language: string, locale: string | undefined) {
  const code = COMMON_LANGUAGES.get(language);
  if (!code) return language;
  const names = new Intl.DisplayNames(locale, { type: 'language', languageDisplay: 'standard' });
  // 语言代码是展示元数据，服务端仍接收原来保存的名称。
  return names.of(code) ?? language;
}

const CUSTOM = 'custom';

interface LanguageSelectProps {
  language: string;
  onChange(language: string): void;
}

export function LanguageSelect({ language, onChange }: LanguageSelectProps) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [custom, setCustom] = useState(() => !COMMON_LANGUAGES.has(language));

  return (
    <div className="translation-settings__language">
      <label htmlFor={id}>{t('translation.targetLanguage')}</label>
      <div className="translation-settings__select">
        <select
          id={id}
          className="text-input"
          name="targetLanguage"
          value={custom ? CUSTOM : language}
          onChange={(event) => {
            const value = event.currentTarget.value;
            setCustom(value === CUSTOM);
            onChange(value === CUSTOM ? '' : value);
          }}
        >
          {[...COMMON_LANGUAGES.keys()].map((name) => (
            <option key={name} value={name}>
              {displayTranslationLanguage(name, i18n.resolvedLanguage)}
            </option>
          ))}
          <option value={CUSTOM}>{t('translation.custom')}</option>
        </select>
        <Icon name="chevron-down" />
      </div>
      {custom && (
        <TextInput
          name="customTargetLanguage"
          aria-label={t('translation.customLabel')}
          value={language}
          placeholder={t('translation.languagePlaceholder')}
          required
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      )}
    </div>
  );
}
