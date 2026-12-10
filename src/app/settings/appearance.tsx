import { useTranslation } from 'react-i18next';
import { i18n, type MessageKey } from '../../i18n';
import type { Theme } from '../../platform/contract';
import { Button, Notice } from '../../ui/primitives';
import type { Appearance } from '../appearance';

type AppearanceState = ReturnType<Appearance['getSnapshot']>;

const CHOICES: ReadonlyArray<{ value: Theme; label: MessageKey; description: MessageKey }> = [
  { value: 'light', label: 'settings.light', description: 'settings.lightDescription' },
  { value: 'dark', label: 'settings.dark', description: 'settings.darkDescription' },
  { value: 'system', label: 'settings.system', description: 'settings.systemDescription' },
];

interface AppearancePanelProps {
  appearance: Appearance;
  state: AppearanceState;
}

function describeIssue(issue: NonNullable<AppearanceState['issue']>): string {
  switch (issue.code) {
    case 'preferencesDamaged':
      return i18n.t('settings.appearanceDamaged');
    case 'recoveryIncompatible':
      return i18n.t('settings.incompatible');
    case 'timeout':
      return i18n.t('settings.themeTimeout');
    default:
      return issue.operation === 'read'
        ? i18n.t('settings.themeReadFailed')
        : i18n.t('settings.themeSaveFailed');
  }
}

export function AppearancePanel({ appearance, state }: AppearancePanelProps) {
  const { t } = useTranslation();
  return (
    <>
      <fieldset
        className="appearance__choices"
        disabled={state.isReading || state.issue?.code === 'recoveryIncompatible'}
      >
        <legend>{t('settings.theme')}</legend>
        <div className="appearance__options">
          {CHOICES.map(({ value, label, description }) => (
            <label
              className={
                state.choice === value
                  ? 'appearance__choice appearance__choice--selected'
                  : 'appearance__choice'
              }
              key={value}
            >
              <span
                className="appearance__sample"
                data-preview-theme={value === 'system' ? state.effective : value}
                aria-hidden="true"
              />
              <span className="appearance__caption">
                <input
                  type="radio"
                  name="appearance"
                  value={value}
                  checked={state.choice === value}
                  onChange={() => appearance.select(value)}
                />
                <strong>{t(label)}</strong>
                <small>{t(description)}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div aria-live="polite">
        {state.issue ? (
          <Notice kind="error">
            <span>{describeIssue(state.issue)}</span>
            <Button
              variant="outline"
              disabled={state.isReading}
              onClick={() => void appearance.retry()}
            >
              {t('common.retry')}
            </Button>
          </Notice>
        ) : state.isSaving ? (
          <Notice>{t('settings.themeSaving')}</Notice>
        ) : null}
      </div>
    </>
  );
}
