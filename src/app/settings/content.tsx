import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

import { TranslationSettingsPanel, useTranslationSettings } from '../../features/translation';
import type { SettingsPage, TranslationGateway } from '../../platform/contract';
import { Button, Icon } from '../../ui/primitives';
import type { Appearance } from '../appearance';
import { AppearancePanel } from './appearance';

import './settings.css';

export interface SettingsContentProps {
  page: SettingsPage;
  selectPage(page: SettingsPage): void;
  appearance: Appearance;
  gateway: TranslationGateway | null;
  busy: boolean;
  onBusyChange(busy: boolean): void;
  inDialog?: boolean;
}

export function SettingsContent({
  page,
  selectPage,
  appearance,
  gateway,
  busy,
  onBusyChange,
  inDialog = false,
}: SettingsContentProps) {
  const theme = useSyncExternalStore(appearance.subscribe, appearance.getSnapshot);
  const translation = useTranslationSettings(gateway);
  const body = useRef<HTMLDivElement>(null);
  const showTranslation = page === 'translation' && !!gateway;

  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [page]);

  return (
    <div className="settings-content">
      <nav className="settings-content__navigation" aria-label="设置分类">
        <Button
          disabled={busy}
          aria-current={!showTranslation ? 'page' : undefined}
          onClick={() => selectPage('appearance')}
        >
          <Icon name="settings" /> 外观
        </Button>
        {gateway && (
          <Button
            disabled={busy}
            aria-current={showTranslation ? 'page' : undefined}
            onClick={() => selectPage('translation')}
          >
            <Icon name="translate" /> 翻译
          </Button>
        )}
      </nav>
      <section className="settings-content__section" aria-labelledby="settings-title">
        <header>
          <h1 id="settings-title">{showTranslation ? 'AI 翻译设置' : '外观设置'}</h1>
          {inDialog && (
            <form method="dialog">
              <Button type="submit" disabled={busy}>
                返回编辑器
              </Button>
            </form>
          )}
        </header>
        <div ref={body} className="settings-content__body">
          <div hidden={showTranslation}>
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
