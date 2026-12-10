import { useId, useState } from 'react';

import { Icon, TextInput } from '../../../ui/primitives';

const COMMON_LANGUAGES = new Set([
  '简体中文',
  '繁体中文',
  '英语',
  '日语',
  '韩语',
  '法语',
  '德语',
  '西班牙语',
  '葡萄牙语',
  '巴西葡萄牙语',
  '意大利语',
  '俄语',
  '乌克兰语',
  '荷兰语',
  '波兰语',
  '土耳其语',
  '阿拉伯语',
  '希伯来语',
  '印地语',
  '泰语',
  '越南语',
  '印度尼西亚语',
  '马来语',
  '瑞典语',
  '希腊语',
]);

const CUSTOM = 'custom';

interface LanguageSelectProps {
  language: string;
  onChange(language: string): void;
}

export function LanguageSelect({ language, onChange }: LanguageSelectProps) {
  const id = useId();
  const [custom, setCustom] = useState(() => !COMMON_LANGUAGES.has(language));

  return (
    <div className="translation-settings__language">
      <label htmlFor={id}>目标语言</label>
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
          {[...COMMON_LANGUAGES].map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value={CUSTOM}>自定义…</option>
        </select>
        <Icon name="chevron-down" />
      </div>
      {custom && (
        <TextInput
          name="customTargetLanguage"
          aria-label="自定义目标语言"
          value={language}
          placeholder="输入语言名称"
          required
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      )}
    </div>
  );
}
