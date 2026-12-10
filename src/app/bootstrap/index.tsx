import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';

import { createBrowserHost } from '../../platform/browser';
import { createTauriHost, hasTauriHost } from '../../platform/tauri';
import { createAppearance, type Appearance } from '../appearance';
import { SettingsWindow } from '../settings';
import { Workspace } from '../shell';

import '../../ui/theme/styles';

export async function startWorkspace() {
  const native = hasTauriHost();
  const host = native ? createTauriHost() : createBrowserHost();
  const container = document.getElementById('root');
  let appearance: Appearance | undefined;
  let root: Root | undefined;
  const settings = host.settingsWindow?.isSettingsWindow ? host.settingsWindow : undefined;

  try {
    if (!container) throw new Error('Missing workspace root');
    const prepared = await createAppearance(host.appearance);
    appearance = prepared;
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
            gateway={host.translation}
          />
        ) : (
          <Workspace
            appearance={prepared}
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
    const message = document.createElement('p');
    message.className = 'startup-message';
    message.setAttribute('role', 'alert');
    message.textContent = '灯下 Markdown 未能完成启动。请关闭窗口后重试。';
    (container ?? document.body).replaceChildren(message);
    console.error('Workspace startup failed', error);
  }

  if (settings) await settings.show();
  else await host.showWorkspace();
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) {
      root?.unmount();
      appearance?.dispose();
    }
  });
}
