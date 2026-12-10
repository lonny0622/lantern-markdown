import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';

import { i18n } from '../../i18n';
import { createBrowserHost } from '../../platform/browser';
import { createTauriHost, hasTauriHost } from '../../platform/tauri';
import { createAppearance, type Appearance } from '../appearance';
import { connectLocalization, type Localization } from '../localization';
import { SettingsWindow } from '../settings';
import { Workspace } from '../shell';

import '../../ui/theme/styles';

export async function startWorkspace() {
  const native = hasTauriHost();
  const host = native ? createTauriHost() : createBrowserHost();
  const container = document.getElementById('root');
  let appearance: Appearance | undefined;
  let localization: Localization | undefined;
  let root: Root | undefined;
  const settings = host.settingsWindow?.isSettingsWindow ? host.settingsWindow : undefined;

  try {
    if (!container) throw new Error('Missing workspace root');
    const [prepared, language] = await Promise.all([
      createAppearance(host.appearance),
      connectLocalization(host.locale),
    ]);
    appearance = prepared;
    localization = language;
    const initialSettingsPage = await settings?.readPage();
    root = createRoot(container);
    const mounted = root;
    flushSync(() => {
      mounted.render(
        settings && initialSettingsPage ? (
          <SettingsWindow
            window={settings}
            initialPage={initialSettingsPage}
            appearance={prepared}
            localization={language}
            gateway={host.translation}
          />
        ) : (
          <Workspace
            appearance={prepared}
            localization={language}
            files={host.documents}
            copyText={host.copyText}
            translationGateway={host.translation}
            onMenuCommand={host.onMenuCommand}
            settingsWindow={host.settingsWindow}
            titleBarOverlay={host.titleBarOverlay}
            browserPreview={!native}
          />
        ),
      );
    });
  } catch (error) {
    root?.unmount();
    appearance?.dispose();
    localization?.dispose();
    const message = document.createElement('p');
    message.className = 'startup-message';
    message.setAttribute('role', 'alert');
    message.textContent = i18n.t('workspace.startupFailed');
    (container ?? document.body).replaceChildren(message);
    console.error('Workspace startup failed', error);
  }

  if (settings) await settings.show();
  else await host.showWorkspace();
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) {
      root?.unmount();
      appearance?.dispose();
      localization?.dispose();
    }
  });
}
