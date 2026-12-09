import { useCallback, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';

import {
  SidebarPanel,
  SIDEBAR_LABELS,
  useSidebarLayout,
  useSidebarPreferences,
  type Sidebar,
} from '../../features/workspace';
import { useDocumentSession, useDraftCheckpoint } from '../../features/documents';
import { EditorSurface, type EditorMode, type EditorSurfaceHandle } from '../../features/editor';
import { useTranslationProbe } from '../../features/translation';
import type { DocumentFiles } from '../../platform/contract';
import { Button, Notice } from '../../ui/primitives';
import type { Appearance } from '../appearance';
import { AppearanceDialog } from './appearance-dialog';
import { useDocumentActions } from '../commands/use-document-actions';
import { DocumentDecisionDialog } from './document-decision';

import './workspace.css';

interface WorkspaceProps {
  appearance: Appearance;
  files: DocumentFiles;
  browserPreview: boolean;
}

export function Workspace({ appearance, files, browserPreview }: WorkspaceProps) {
  const documents = useDocumentSession(files);
  const editor = useRef<EditorSurfaceHandle>(null);
  const [mode, setMode] = useState<EditorMode | null>(null);
  const [switching, setSwitching] = useState(false);
  const [composing, setComposing] = useState(false);
  const translation = useTranslationProbe(documents.document?.fileId, documents.revision);
  const { setComposing: setTranslationComposing } = translation;
  const onCompositionChange = useCallback(
    (active: boolean) => {
      appearance.setComposing(active);
      setTranslationComposing(active);
      setComposing(active);
    },
    [appearance, setTranslationComposing],
  );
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

  const {
    documentDecision,
    requestOpenDocument,
    requestSaveDocument,
    resolveDocumentDecision,
    switchMode,
  } = useDocumentActions({
    documents,
    editor,
    composing,
    switching,
    setSwitching,
    resetMode: () => setMode(null),
  });

  const captureDraft = useCallback(() => editor.current?.capture() ?? null, []);
  useDraftCheckpoint({
    fileId: documents.document?.fileId,
    dirty: documents.dirty,
    paused:
      documents.busy ||
      !mode ||
      switching ||
      composing ||
      documentDecision !== null ||
      documents.document?.recoveryUnverified === true,
    captureMarkdown: captureDraft,
    write: documents.checkpoint,
    reportError: documents.setNotice,
  });

  const filename = documents.document?.displayPath.split(/[\\/]/).at(-1);
  const openLabel = browserPreview ? '打开样例' : '打开文件';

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
          {documents.document ? (
            <>
              <div className="workspace__document-toolbar">
                <span className="workspace__filename" title={documents.document.displayPath}>
                  {filename}
                  {documents.dirty ? ' · 未保存' : ''}
                  {documents.recovered ? ' · 已恢复草稿' : ''}
                </span>
                <Button
                  onClick={requestOpenDocument}
                  disabled={documents.busy || switching || documentDecision !== null}
                >
                  {openLabel}
                </Button>
                <Button
                  onClick={() => void switchMode()}
                  disabled={!mode || switching || documents.busy || documentDecision !== null}
                >
                  {mode === 'source' ? '可视编辑' : '查看源码'}
                </Button>
                <Button
                  variant="primary"
                  onClick={requestSaveDocument}
                  disabled={!mode || switching || documents.busy || documentDecision !== null}
                >
                  保存
                </Button>
                {mode === 'visual' && (
                  <Button onClick={translation.start} disabled={translation.pending}>
                    延迟译文测试
                  </Button>
                )}
              </div>
              {documents.notice && <Notice kind="error">{documents.notice}</Notice>}
              <div className="workspace__document">
                <EditorSurface
                  key={documents.document.fileId}
                  ref={editor}
                  markdown={documents.document.markdown}
                  onEdit={documents.markEdited}
                  onMode={setMode}
                  onCompositionChange={onCompositionChange}
                />
                {mode === 'visual' && (translation.pending || translation.visible) && (
                  <output className="workspace__translation-probe" aria-live="polite">
                    {translation.visible ? '模拟译文 · 延迟结果已经返回。' : '等待模拟译文'}
                  </output>
                )}
              </div>
            </>
          ) : (
            <div className="workspace__reading">
              <section className="empty-workspace" aria-labelledby="workspace-title">
                <span className="lantern-mark lantern-mark--large" aria-hidden="true" />
                <h1 id="workspace-title">灯下 Markdown</h1>
                <p>未打开文档</p>
                <Button variant="primary" onClick={requestOpenDocument} disabled={documents.busy}>
                  {openLabel}
                </Button>
                {documents.notice && <Notice kind="error">{documents.notice}</Notice>}
              </section>
            </div>
          )}
        </main>
        {renderSidebar('outline')}
      </div>

      <footer className="workspace__status">
        <span>
          {mode === 'visual' ? '可视编辑' : mode === 'source' ? 'Markdown 源码' : '空工作区'}
        </span>
        <span>{theme.effective === 'dark' ? '深色' : '浅色'}</span>
      </footer>
      <AppearanceDialog
        dialog={settings}
        appearance={appearance}
        state={theme}
        onClose={() => settingsTrigger.current?.focus()}
      />
      <DocumentDecisionDialog decision={documentDecision} onClose={resolveDocumentDecision} />
    </div>
  );
}
