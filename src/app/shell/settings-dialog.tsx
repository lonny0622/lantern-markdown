import type { ReactNode } from 'react';

import { Button, Icon, useModalDialog } from '../../ui/primitives';

export type SettingsPage = 'appearance' | 'translation';

interface SettingsDialogProps {
  page: SettingsPage | null;
  hasTranslation: boolean;
  busy: boolean;
  selectPage(page: SettingsPage): void;
  onClose(): void;
  children: ReactNode;
}

export function SettingsDialog({
  page,
  hasTranslation,
  busy,
  selectPage,
  onClose,
  children,
}: SettingsDialogProps) {
  const modal = useModalDialog(page !== null, !busy);

  return (
    <dialog
      {...modal}
      className="workspace-dialog workspace-settings"
      aria-labelledby="settings-title"
      onClose={onClose}
    >
      <nav className="workspace-settings__navigation" aria-label="设置分类">
        <Button
          disabled={busy}
          aria-current={page === 'appearance' ? 'page' : undefined}
          onClick={() => selectPage('appearance')}
        >
          <Icon name="settings" /> 外观
        </Button>
        {hasTranslation && (
          <Button
            disabled={busy}
            aria-current={page === 'translation' ? 'page' : undefined}
            onClick={() => selectPage('translation')}
          >
            <Icon name="translate" /> 翻译
          </Button>
        )}
      </nav>
      <section className="workspace-settings__content" aria-labelledby="settings-title">
        <header>
          <h2 id="settings-title">{page === 'translation' ? 'AI 翻译设置' : '外观设置'}</h2>
          <form method="dialog">
            <Button type="submit" disabled={busy}>
              返回编辑器
            </Button>
          </form>
        </header>
        <div key={page} className="workspace-settings__body">
          {children}
        </div>
      </section>
    </dialog>
  );
}
