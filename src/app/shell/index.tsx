import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from 'react';

import { describeDocumentError, isDirty, useDocumentSession } from '../../features/documents';
import {
  OutlinePanel,
  SourcePreview,
  recoveryContent,
  useDocumentOutline,
  type EditorMode,
  type EditorSurfaceHandle,
} from '../../features/editor';
import {
  TranslationConsentDialog,
  TranslationSettingsDialog,
  TranslationStatus,
} from '../../features/translation';
import {
  DocumentTabs,
  FileTree,
  SidebarPanel,
  SIDEBAR_LABELS,
  useFileTree,
  useSidebarLayout,
  useSidebarPreferences,
  useWorkspaceCheckpoint,
  type Sidebar,
} from '../../features/workspace';
import {
  toDesktopError,
  type DesktopHost,
  type DocumentFiles,
  type FolderEntry,
  type TranslationGateway,
  type WorkspaceCommand,
} from '../../platform/contract';
import { Button, Notice } from '../../ui/primitives';
import type { Appearance } from '../appearance';
import { useDocumentActions } from '../commands/use-document-actions';
import { useTranslationWorkspace } from '../commands/use-translation-workspace';
import { AppearanceDialog } from './appearance-dialog';
import { DocumentDecisionDialog } from './document-decision';
import { DocumentPane } from './document-pane';
import { useWorkspaceEvents, useWorkspaceStartup } from './use-workspace-lifecycle';

import './workspace.css';

interface WorkspaceProps {
  appearance: Appearance;
  files: DocumentFiles;
  translationGateway: TranslationGateway | null;
  onMenuCommand: DesktopHost['onMenuCommand'];
  browserPreview: boolean;
}

export function Workspace({
  appearance,
  files,
  translationGateway,
  onMenuCommand,
  browserPreview,
}: WorkspaceProps) {
  const documents = useDocumentSession(files);
  const { document, state, restore, setMode, setNotice } = documents;
  const editorHosts = useRef(new Map<string, EditorSurfaceHandle>());
  const [composing, setComposing] = useState(false);
  const [previewTab, setPreviewTab] = useState<string | null>(null);
  const closing = useRef(false);
  const editorArea = useRef<HTMLElement>(null);
  const documentToolbar = useRef<HTMLDivElement>(null);
  const focusOpenedTreeDocument = useRef(false);
  const pendingScroll = useRef<{ tabId: string; offset: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLDialogElement>(null);
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const translationTrigger = useRef<HTMLButtonElement>(null);
  const fileTreeToggle = useRef<HTMLButtonElement>(null);
  const outlineToggle = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useSidebarPreferences();
  const sidebars = useSidebarLayout(frame, expanded, setExpanded);
  const tree = useFileTree(files);
  const { restore: restoreTree } = tree;
  const { generation, starting } = useWorkspaceStartup({
    files,
    restore,
    restoreTree,
    setExpanded,
    setNotice,
  });
  const theme = useSyncExternalStore(appearance.subscribe, appearance.getSnapshot);
  const translation = useTranslationWorkspace({
    document,
    tabs: state.tabs,
    gateway: translationGateway,
    composing,
    getEditor,
  });
  const { deferPresentation } = translation;
  const compositionChanged = useCallback(
    (active: boolean) => {
      appearance.setComposing(active);
      if (active) deferPresentation();
      setComposing(active);
    },
    [appearance, deferPresentation],
  );

  const register = useCallback((tabId: string, editor: EditorSurfaceHandle | null) => {
    if (editor) editorHosts.current.set(tabId, editor);
    else editorHosts.current.delete(tabId);
  }, []);

  function getEditor(tabId = documents.getState().activeTabId ?? '') {
    return editorHosts.current.get(tabId) ?? null;
  }

  function freeze() {
    const tabId = documents.getState().activeTabId;
    if (!tabId) return true;
    const snapshot = getEditor(tabId)?.capture();
    documents.remember(
      tabId,
      {
        offset: snapshot?.offset ?? documents.getPosition(tabId)?.offset ?? 0,
        scrollTop:
          pendingScroll.current?.tabId === tabId
            ? pendingScroll.current.offset
            : Math.max(0, Math.round(editorArea.current?.scrollTop ?? 0)),
      },
      recoveryContent(snapshot ?? null),
    );
    return documents.hasDrafts();
  }

  function finishClose() {
    void files
      .finishClose()
      .catch((error) => setNotice(describeDocumentError(toDesktopError(error).code)));
  }

  const actions = useDocumentActions({
    files,
    documents,
    getEditor,
    freeze,
    finishClose,
    composing,
  });
  const { flush, request } = useWorkspaceCheckpoint({
    files,
    generation,
    blocked: composing || actions.switching || documents.busy,
    capture() {
      freeze();
      return {
        activeTabId: documents.getState().activeTabId,
        tabs: documents.checkpointTabs(),
        folderTree: tree.folder
          ? {
              folderId: tree.folder.root.folderId,
              expandedDirectories: tree.folder.expandedDirectories,
            }
          : null,
        sidebars: { fileTree: expanded['file-tree'], outline: expanded.outline },
      };
    },
    report: setNotice,
  });

  function handleClose() {
    if (closing.current) return;
    if (actions.blocked) {
      setNotice('请先完成正在进行的输入或文件操作，再关闭窗口。');
      return;
    }
    closing.current = true;
    const before = documents.getState();
    const recoverable = freeze();
    request();
    void flush().then((stored) => {
      closing.current = false;
      const latest = documents.getState();
      if (latest !== before) {
        setNotice('关闭前工作区发生变化，请再次关闭窗口。');
      } else if (recoverable && stored) {
        finishClose();
      } else {
        actions.confirmCloseWorkspace();
      }
    });
  }

  useWorkspaceEvents({
    files,
    starting,
    blocked: actions.blocked,
    addFiles: actions.addFiles,
    requestClose: handleClose,
    setNotice,
  });

  useEffect(() => {
    if (!starting && !composing && !actions.switching && !documents.busy) request();
  }, [
    starting,
    composing,
    actions.switching,
    documents.busy,
    state,
    tree.folder,
    expanded,
    request,
  ]);

  const activeId = state.activeTabId;
  const editorVersion = document?.editorVersion;
  const activeMode = document?.mode;
  const modeChanged = useCallback(
    (tabId: string, mode: EditorMode | null) => {
      setMode(tabId, mode);
      if (mode && pendingScroll.current?.tabId === tabId && editorArea.current) {
        editorArea.current.scrollTop = pendingScroll.current.offset;
        pendingScroll.current = null;
      }
    },
    [setMode],
  );

  const restoreScroll = useEffectEvent(() => {
    const area = editorArea.current;
    pendingScroll.current = null;
    if (!area || !document) return;
    const offset =
      documents.getPosition(document.tabId)?.scrollTop ?? document.initialPosition.scrollTop;
    if (getEditor(document.tabId)?.ready()) area.scrollTop = offset;
    else {
      area.scrollTop = 0;
      pendingScroll.current = { tabId: document.tabId, offset };
    }
  });

  useLayoutEffect(() => {
    restoreScroll();
  }, [activeId, editorVersion]);

  const runCommand = useEffectEvent((command: WorkspaceCommand) => {
    if (
      starting ||
      actions.blocked ||
      settings.current?.open ||
      translation.settingsOpen ||
      translation.consent
    )
      return;
    switch (command) {
      case 'open-file':
        void actions.open();
        break;
      case 'open-folder':
        void chooseFolder();
        break;
      case 'save':
      case 'save-as':
        actions.saveActive(command === 'save-as');
        break;
      case 'close-tab':
        if (activeId) actions.closeTab(activeId);
        break;
      case 'toggle-mode':
        void actions.switchMode();
        break;
      case 'undo':
      case 'redo':
        if (!window.document.querySelector('dialog:modal')) getEditor()?.runHistory(command);
        break;
    }
  });

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && window.document.querySelector('dialog:modal')) {
      // WebKit 的默认撤销可能触及弹窗背后的正文。
      event.preventDefault();
      return;
    }
    if (event.isComposing) return;
    if (key === 'z' && event.target instanceof Element && event.target.closest('.editor-surface')) {
      // 编辑器的键位先运行，窗口只补上未处理的快捷键。
      if (!event.defaultPrevented) {
        event.preventDefault();
        runCommand(event.shiftKey ? 'redo' : 'undo');
      }
      return;
    }
    const shortcuts: Readonly<Record<string, WorkspaceCommand | undefined>> = {
      o: event.shiftKey ? 'open-folder' : 'open-file',
      s: event.shiftKey ? 'save-as' : 'save',
      w: activeId && !event.shiftKey ? 'close-tab' : undefined,
      m: event.shiftKey ? 'toggle-mode' : undefined,
    };
    const command = Object.hasOwn(shortcuts, key) ? shortcuts[key] : undefined;
    if (command) {
      event.preventDefault();
      runCommand(command);
    }
  });

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    const keyboard = (event: KeyboardEvent) => onShortcut(event);
    window.addEventListener('keydown', keyboard);
    void onMenuCommand((command) => {
      if (!disposed) runCommand(command);
    })
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(console.error);
    return () => {
      disposed = true;
      unlisten?.();
      window.removeEventListener('keydown', keyboard);
    };
  }, [onMenuCommand]);

  async function chooseFolder() {
    if (actions.blocked || starting) return;
    const root = await documents.run(() => files.chooseFolder());
    if (!root) return;
    restoreTree({ root, expandedDirectories: [], issue: null });
    if (!sidebars.inline['file-tree'] && sidebars.overlay !== 'file-tree')
      sidebars.toggle('file-tree');
  }

  function openSettings(event: MouseEvent<HTMLButtonElement>) {
    settingsTrigger.current = event.currentTarget;
    settings.current?.showModal();
  }

  function closeSidebar(sidebar: Sidebar) {
    sidebars.close(sidebar);
    const trigger = sidebar === 'file-tree' ? fileTreeToggle : outlineToggle;
    trigger.current?.focus();
  }

  const visibleOverlay = sidebars.overlay;
  const treeVisible = sidebars.inline['file-tree'] || visibleOverlay === 'file-tree';
  const outlineVisible = sidebars.inline.outline || visibleOverlay === 'outline';
  const outline = useDocumentOutline({
    tabId: activeId,
    documentKey: `${activeId}:${editorVersion}:${activeMode}`,
    revisionKey: `${document?.revision}:${document?.editorReady}`,
    editor: getEditor,
    viewport: editorArea,
    toolbar: documentToolbar,
    visible: outlineVisible,
    composing,
  });

  async function openFromTree(entry: FolderEntry) {
    if (!tree.folder || !(await actions.openTreeFile(tree.folder.root.folderId, entry))) return;
    if (visibleOverlay === 'file-tree') {
      focusOpenedTreeDocument.current = true;
      sidebars.close('file-tree');
    }
  }

  const focusEditorAfterOverlay = useEffectEvent(() => {
    if (visibleOverlay || !focusOpenedTreeDocument.current) return;
    focusOpenedTreeDocument.current = false;
    getEditor()?.focus();
  });

  useLayoutEffect(() => {
    focusEditorAfterOverlay();
  }, [visibleOverlay, activeId]);

  function renderSidebar(sidebar: Sidebar) {
    const isOverlay = visibleOverlay === sidebar;
    if (!isOverlay && !sidebars.inline[sidebar]) return null;
    return (
      <SidebarPanel
        sidebar={sidebar}
        overlay={isOverlay}
        trigger={sidebar === 'file-tree' ? fileTreeToggle : outlineToggle}
        close={() => sidebars.close(sidebar)}
      >
        {sidebar === 'file-tree' ? (
          <FileTree
            tree={tree}
            activePath={document?.displayPath ?? null}
            disabled={starting || actions.blocked}
            choose={() => void chooseFolder()}
            open={(entry) => void openFromTree(entry)}
          />
        ) : document ? (
          <OutlinePanel
            entries={outline.entries}
            activePosition={outline.activePosition}
            loading={outline.loading && (document.editorReady || !document.mode)}
            current={outline.current}
            collapsed={outline.collapsed}
            onToggle={outline.toggle}
            onNavigate={(position) => {
              if (outline.navigate(position) && isOverlay) closeSidebar('outline');
            }}
          />
        ) : null}
      </SidebarPanel>
    );
  }

  const openLabel = browserPreview ? '打开样例' : '打开文件';
  const saveDisabled = !document?.editorReady || actions.blocked;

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
          {translationGateway && (
            <Button ref={translationTrigger} onClick={translation.openSettings}>
              翻译设置
            </Button>
          )}
          <Button onClick={openSettings}>外观</Button>
        </nav>
      </header>

      <DocumentTabs
        tabs={state.tabs.map((tab) => ({ ...tab, dirty: isDirty(tab) }))}
        activeTabId={activeId}
        disabled={actions.blocked}
        activate={actions.activate}
        close={actions.closeTab}
      />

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
        <main
          className="workspace__editor"
          aria-label="编辑区"
          ref={editorArea}
          onScroll={() => {
            request();
            outline.locate();
          }}
          inert={visibleOverlay !== null}
        >
          {document ? (
            <>
              <div className="workspace__document-toolbar" ref={documentToolbar}>
                <span
                  className="workspace__filename"
                  title={document.displayPath ?? document.title}
                >
                  {document.title}
                  {documents.dirty ? ' · 未保存' : ''}
                  {document.restored ? ' · 已恢复草稿' : ''}
                </span>
                <Button onClick={() => void actions.open()} disabled={actions.blocked}>
                  {openLabel}
                </Button>
                <Button onClick={() => void actions.switchMode()} disabled={saveDisabled}>
                  {activeMode === 'source' ? '可视编辑' : '查看源码'}
                </Button>
                <Button
                  variant="primary"
                  onClick={() => actions.saveActive()}
                  disabled={saveDisabled}
                >
                  保存
                </Button>
                <Button onClick={() => actions.saveActive(true)} disabled={saveDisabled}>
                  另存为
                </Button>
                {activeMode === 'visual' && (
                  <Button
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => getEditor()?.insertTable()}
                    disabled={saveDisabled}
                  >
                    插入表格
                  </Button>
                )}
                {activeMode === 'source' && (
                  <Button
                    aria-expanded={previewTab === activeId}
                    onClick={() => setPreviewTab(previewTab === activeId ? null : activeId)}
                  >
                    图表与 HTML
                  </Button>
                )}
                {activeMode === 'visual' && translationGateway && (
                  <Button
                    onClick={translation.toggle}
                    disabled={saveDisabled}
                    aria-pressed={translation.enabled}
                  >
                    {translation.enabled ? '关闭双语' : '开启双语'}
                  </Button>
                )}
              </div>
              {documents.notice && (
                <Notice kind="error">
                  {documents.notice}{' '}
                  {document.fileId && (
                    <Button onClick={() => void actions.reviewDisk()} disabled={actions.blocked}>
                      核对磁盘版本
                    </Button>
                  )}
                </Notice>
              )}
              <div
                className="workspace__document"
                role="tabpanel"
                id="active-document"
                aria-labelledby={`tab-${document.tabId}`}
              >
                {document.issue && (
                  <Notice kind="info">{describeDocumentError(document.issue)}</Notice>
                )}
                {state.tabs
                  .filter((tab) => tab.visited)
                  .map((tab) => (
                    <DocumentPane
                      key={`${tab.tabId}:${tab.editorVersion}`}
                      tab={tab}
                      active={tab.tabId === activeId}
                      register={register}
                      markEdited={documents.markEdited}
                      modeChanged={modeChanged}
                      compositionChanged={compositionChanged}
                    />
                  ))}
                {activeMode === 'source' && previewTab === activeId && (
                  <SourcePreview
                    key={activeId}
                    revision={document.revision}
                    composing={composing}
                    readMarkdown={() => getEditor()?.capture()?.markdown ?? null}
                  />
                )}
                {translation.current && (
                  <TranslationStatus
                    status={translation.current}
                    composing={composing}
                    retry={translation.retryFailed}
                  />
                )}
              </div>
            </>
          ) : (
            <div className="workspace__reading">
              <section className="empty-workspace" aria-labelledby="workspace-title">
                <span className="lantern-mark lantern-mark--large" aria-hidden="true" />
                <h1 id="workspace-title">灯下 Markdown</h1>
                <p>{starting ? '正在恢复工作区…' : '未打开文档'}</p>
                <Button
                  variant="primary"
                  onClick={() => void actions.open()}
                  disabled={starting || actions.blocked}
                >
                  {openLabel}
                </Button>
                <Button onClick={() => void chooseFolder()} disabled={starting || actions.blocked}>
                  打开文件夹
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
          {activeMode === 'visual'
            ? '可视编辑'
            : activeMode === 'source'
              ? 'Markdown 源码'
              : '空工作区'}
        </span>
        <span>{theme.effective === 'dark' ? '深色' : '浅色'}</span>
      </footer>
      <AppearanceDialog
        dialog={settings}
        appearance={appearance}
        state={theme}
        onClose={() => settingsTrigger.current?.focus()}
      />
      {translation.settingsOpen && translationGateway && (
        <TranslationSettingsDialog
          key={translation.settings ? 'ready' : 'reading'}
          gateway={translationGateway}
          settings={translation.settings}
          error={translation.error}
          retry={translation.retry}
          onSave={translation.apply}
          onClose={() => {
            translation.closeSettings();
            translationTrigger.current?.focus();
          }}
        />
      )}
      {translation.consent && translation.settings && (
        <TranslationConsentDialog
          destination={translation.settings.baseUrl}
          onConfirm={translation.confirm}
          onClose={translation.closeConsent}
        />
      )}
      <DocumentDecisionDialog
        decision={actions.decision}
        canSaveTab={document?.editorReady ?? false}
        onClose={actions.resolve}
      />
    </div>
  );
}
