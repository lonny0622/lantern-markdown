import { useTranslation } from 'react-i18next';
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

import { TranslationSettingsPanel, useTranslationSettings } from '../../features/translation';
import type { SettingsPage, TranslationGateway } from '../../platform/contract';
import { Button, Icon } from '../../ui/primitives';
import type { Appearance } from '../appearance';
import type { Localization } from '../localization';
import { AppearancePanel } from './appearance';
import { InterfaceLanguage } from './interface-language';

import './settings.css';

export interface SettingsContentProps {
  page: SettingsPage;
  selectPage(page: SettingsPage): void;
  appearance: Appearance;
  localization: Localization;
  gateway: TranslationGateway | null;
  busy: boolean;
  onBusyChange(busy: boolean): void;
  inDialog?: boolean;
}

export function SettingsContent({
  page,
  selectPage,
  appearance,
  localization,
  gateway,
  busy,
  onBusyChange,
  inDialog = false,
}: SettingsContentProps) {
  const { t } = useTranslation();
  const theme = useSyncExternalStore(appearance.subscribe, appearance.getSnapshot);
  const translation = useTranslationSettings(gateway);
  const body = useRef<HTMLDivElement>(null);
  const showTranslation = page === 'translation' && !!gateway;

  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [page]);

  return (
    <div className="settings-content">
      <nav className="settings-content__navigation" aria-label={t('settings.categories')}>
        <Button
          disabled={busy}
          aria-current={!showTranslation ? 'page' : undefined}
          onClick={() => selectPage('appearance')}
        >
          <Icon name="settings" /> {t('settings.appearance')}
        </Button>
        {gateway && (
          <Button
            disabled={busy}
            aria-current={showTranslation ? 'page' : undefined}
            onClick={() => selectPage('translation')}
          >
            <Icon name="translate" /> {t('settings.translation')}
          </Button>
        )}
      </nav>
      <section className="settings-content__section" aria-labelledby="settings-title">
        <header>
          <h1 id="settings-title">
            {showTranslation ? t('settings.translationTitle') : t('settings.appearanceTitle')}
          </h1>
          {inDialog && (
            <form method="dialog">
              <Button type="submit" disabled={busy}>
                {t('settings.backToEditor')}
              </Button>
            </form>
          )}
        </header>
        <div ref={body} className="settings-content__body">
          <div hidden={showTranslation}>
            <InterfaceLanguage localization={localization} />
            <AppearancePanel appearance={appearance} state={theme} />
          </div>
          {gateway && (
            <div hidden={!showTranslation}>
              <TranslationSettingsPanel
                key={translation.settings ? 'ready' : 'reading'}
                gateway={gateway}
                settings={translation.settings}
                error={translation.error}
                retry={translation.retry}
                onSave={translation.apply}
                onBusyChange={onBusyChange}
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
