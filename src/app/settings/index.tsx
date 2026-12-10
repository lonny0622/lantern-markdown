import { useEffect, useState } from 'react';

import type { DesktopSettingsWindow, SettingsPage } from '../../platform/contract';
import { useModalDialog } from '../../ui/primitives';
import { SettingsContent, type SettingsContentProps } from './content';

interface SettingsWindowProps extends Pick<
  SettingsContentProps,
  'appearance' | 'gateway' | 'localization'
> {
  window: DesktopSettingsWindow;
  initialPage: SettingsPage;
}

export function SettingsWindow({
  window,
  initialPage,
  appearance,
  gateway,
  localization,
}: SettingsWindowProps) {
  const [page, setPage] = useState(initialPage);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let receivedPage = false;
    let stop: (() => void) | undefined;
    void window
      .onPageChange((next) => {
        if (!active) return;
        receivedPage = true;
        setPage(next);
      })
      .then(async (unsubscribe) => {
        if (!active) {
          unsubscribe();
          return;
        }
        stop = unsubscribe;
        const current = await window.readPage();
        if (active && !receivedPage) setPage(current);
      })
      .catch(console.error);

    return () => {
      active = false;
      stop?.();
    };
  }, [window]);

  return (
    <main
      className="settings-window"
      aria-labelledby="settings-title"
      onKeyDown={(event) => {
        if (
          event.key === 'Escape' &&
          !event.nativeEvent.isComposing &&
          !event.defaultPrevented &&
          !busy
        ) {
          event.preventDefault();
          void window.close().catch(console.error);
        }
      }}
    >
      <SettingsContent
        page={page}
        selectPage={setPage}
        appearance={appearance}
        localization={localization}
        gateway={gateway}
        busy={busy}
        onBusyChange={setBusy}
      />
    </main>
  );
}

interface LocalSettingsProps extends Pick<
  SettingsContentProps,
  'appearance' | 'gateway' | 'localization'
> {
  page: SettingsPage | null;
  selectPage(page: SettingsPage): void;
  onClose(): void;
}

export function LocalSettings({
  page,
  selectPage,
  appearance,
  gateway,
  localization,
  onClose,
}: LocalSettingsProps) {
  const [busy, setBusy] = useState(false);
  const modal = useModalDialog(page !== null, !busy);
  return (
    <dialog
      {...modal}
      className="workspace-dialog settings-dialog"
      aria-labelledby="settings-title"
      onClose={onClose}
    >
      {page && (
        <SettingsContent
          page={page}
          selectPage={selectPage}
          appearance={appearance}
          localization={localization}
          gateway={gateway}
          busy={busy}
          onBusyChange={setBusy}
          inDialog
        />
      )}
    </dialog>
  );
}
