import { useRef, useSyncExternalStore, type MouseEvent } from 'react';

import {
  SidebarPanel,
  SIDEBAR_LABELS,
  useSidebarLayout,
  useSidebarPreferences,
  type Sidebar,
} from '../../features/workspace';
import { Button } from '../../ui/primitives';
import type { Appearance } from '../appearance';
import { AppearanceDialog } from './appearance-dialog';

import './workspace.css';

export function Workspace({ appearance }: { appearance: Appearance }) {
  const theme = useSyncExternalStore(appearance.subscribe, appearance.getSnapshot);
  const frame = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLDialogElement>(null);
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const fileTreeToggle = useRef<HTMLButtonElement>(null);
  const outlineToggle = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useSidebarPreferences();
  const sidebars = useSidebarLayout(frame, expanded, setExpanded);

  function openSettings(event: MouseEvent<HTMLButtonElement>) {
    settingsTrigger.current = event.currentTarget;
    settings.current?.showModal();
  }

  function closeSidebar(sidebar: Sidebar) {
    sidebars.close(sidebar);
    const trigger = sidebar === 'file-tree' ? fileTreeToggle : outlineToggle;
    trigger.current?.focus();
  }

  function renderSidebar(sidebar: Sidebar) {
    const isOverlay = sidebars.overlay === sidebar;
    if (!isOverlay && !sidebars.inline[sidebar]) return null;
    return (
      <SidebarPanel
        sidebar={sidebar}
        overlay={isOverlay}
        trigger={sidebar === 'file-tree' ? fileTreeToggle : outlineToggle}
        close={() => sidebars.close(sidebar)}
      />
    );
  }

  const visibleOverlay = sidebars.overlay;
  const treeVisible = sidebars.inline['file-tree'] || visibleOverlay === 'file-tree';
  const outlineVisible = sidebars.inline.outline || visibleOverlay === 'outline';

  return (
    <div className="workspace" ref={frame}>
      <header className="workspace__toolbar">
        <div className="workspace__identity">
          <span className="lantern-mark" aria-hidden="true" />
          <span>灯下 Markdown</span>
        </div>
        <nav aria-label="工作区" className="workspace__actions">
          <Button
            ref={fileTreeToggle}
            aria-controls={treeVisible ? 'workspace-file-tree' : undefined}
            aria-expanded={treeVisible}
            onClick={() => sidebars.toggle('file-tree')}
          >
            {SIDEBAR_LABELS['file-tree']}
          </Button>
          <Button
            ref={outlineToggle}
            aria-controls={outlineVisible ? 'workspace-outline' : undefined}
            aria-expanded={outlineVisible}
            onClick={() => sidebars.toggle('outline')}
          >
            {SIDEBAR_LABELS.outline}
          </Button>
          <Button onClick={openSettings}>外观</Button>
        </nav>
      </header>

      <div className="workspace__body">
        {visibleOverlay && (
          <button
            type="button"
            className="workspace__dismiss-overlay"
            aria-label={`关闭${SIDEBAR_LABELS[visibleOverlay]}`}
            tabIndex={-1}
            onClick={() => closeSidebar(visibleOverlay)}
          />
        )}
        {renderSidebar('file-tree')}
        <main className="workspace__editor" aria-label="编辑区">
          <div className="workspace__reading">
            <section className="empty-workspace" aria-labelledby="workspace-title">
              <span className="lantern-mark lantern-mark--large" aria-hidden="true" />
              <h1 id="workspace-title">灯下 Markdown</h1>
              <p>未打开文档</p>
              <Button variant="primary" onClick={openSettings}>
                外观设置
              </Button>
            </section>
          </div>
        </main>
        {renderSidebar('outline')}
      </div>

      <footer className="workspace__status">
        <span>空工作区</span>
        <span>{theme.effective === 'dark' ? '深色' : '浅色'}</span>
      </footer>
      <AppearanceDialog
        dialog={settings}
        appearance={appearance}
        state={theme}
        onClose={() => settingsTrigger.current?.focus()}
      />
    </div>
  );
}
