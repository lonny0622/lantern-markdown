import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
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
  TranslationSettingsPanel,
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
import { useAutoHideScrollbar } from '../../ui/navigation';
import { Button, IconButton, Notice } from '../../ui/primitives';
import type { Appearance } from '../appearance';
import { useDocumentActions } from '../commands/use-document-actions';
import { useDocumentLinks } from '../commands/use-document-links';
import { useTranslationWorkspace } from '../commands/use-translation-workspace';
import { AppearancePanel } from './appearance-dialog';
import { DocumentControls } from './document-controls';
import { DocumentDecisionDialog } from './document-decision';
import { DocumentPane } from './document-pane';
import { SettingsDialog, type SettingsPage } from './settings-dialog';
import { useWorkspaceEvents, useWorkspaceStartup } from './use-workspace-lifecycle';
import { Welcome } from './welcome';

import './workspace.css';
import './dialogs.css';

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
  const editorScrollbar = useAutoHideScrollbar();
  const { document, state, restore, setMode, setNotice } = documents;
  const editorHosts = useRef(new Map<string, EditorSurfaceHandle>());
  const [composing, setComposing] = useState(false);
  const [previewTab, setPreviewTab] = useState<string | null>(null);
  const closing = useRef(false);
  const editorArea = useRef<HTMLElement>(null);
  const focusOpenedDocument = useRef(false);
  const pendingScroll = useRef<{ tabId: string; offset: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const settingsTrigger = useRef<HTMLButtonElement>(null);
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
  const documentLinks = useDocumentLinks({
    active: document,
    files,
    folderIds: tree.folders.map((folder) => folder.root.folderId),
    blocked: starting || actions.blocked,
    viewport: editorArea,
    editor: getEditor,
    run: documents.run,
    open(file) {
      actions.addFiles({ files: [file], failures: [] });
      const latest = documents.getState();
      const targetId = latest.pendingTabId ?? latest.activeTabId;
      return latest.tabs.find((tab) => tab.tabId === targetId)?.fileId === file.fileId;
    },
    notify: setNotice,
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
        folders: tree.folders.map(({ root, expanded, expandedDirectories }) => ({
          folderId: root.folderId,
          expanded,
          expandedDirectories,
        })),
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
    tree.folders,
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
      appearanceOpen ||
      translation.settingsOpen ||
      translation.consent
    )
      return;
    switch (command) {
      case 'new-document':
        createDocument();
        break;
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
      n: event.shiftKey ? undefined : 'new-document',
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
    const batch = await documents.run(() => files.chooseFolders());
    if (!batch) return;
    if (batch.failures[0]) {
      const failure = batch.failures[0];
      setNotice(`${failure.displayPath} · ${describeDocumentError(failure.error.code)}`);
    }
    if (!batch.folders.length) return;
    tree.add(batch.folders);
    if (!sidebars.inline['file-tree'] && sidebars.overlay !== 'file-tree')
      sidebars.toggle('file-tree');
  }

  function selectSettings(page: SettingsPage) {
    setAppearanceOpen(page === 'appearance');
    if (page === 'translation') translation.openSettings();
    else translation.closeSettings();
  }

  function createDocument() {
    if (actions.create()) focusOpenedDocument.current = true;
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
    visible: outlineVisible,
    composing,
  });

  async function openFromTree(folderId: string, entry: FolderEntry) {
    if (!(await actions.openTreeFile(folderId, entry))) return;
    if (visibleOverlay === 'file-tree') {
      focusOpenedDocument.current = true;
      if (!documents.getState().pendingTabId) sidebars.close('file-tree');
    }
  }

  const focusNewEditor = useEffectEvent(() => {
    if (state.pendingTabId || !focusOpenedDocument.current) return;
    if (visibleOverlay === 'file-tree') {
      sidebars.close('file-tree');
      return;
    }
    const editor = getEditor();
    if (visibleOverlay) return;
    focusOpenedDocument.current = false;
    if (editor?.ready()) editor.focus();
  });

  useLayoutEffect(() => {
    focusNewEditor();
  }, [visibleOverlay, activeId, document?.editorReady, state.pendingTabId]);

  function renderSidebar(sidebar: Sidebar) {
    const isOverlay = visibleOverlay === sidebar;
    return (
      <SidebarPanel
        sidebar={sidebar}
        overlay={!sidebars.canInline[sidebar]}
        visible={isOverlay || sidebars.inline[sidebar]}
        size={sidebars.sizes[sidebar]}
        onResize={(widthPx) => sidebars.resize(sidebar, widthPx)}
        trigger={sidebar === 'file-tree' ? fileTreeToggle : outlineToggle}
        close={() => sidebars.close(sidebar)}
      >
        {sidebar === 'file-tree' ? (
          <FileTree
            tree={tree}
            activePath={document?.displayPath ?? null}
            disabled={starting || actions.blocked}
            choose={() => void chooseFolder()}
            open={(folderId, entry) => void openFromTree(folderId, entry)}
          />
        ) : document ? (
          <OutlinePanel
            entries={outline.entries}
            activePosition={outline.activePosition}
            loading={outline.loading && (document.editorReady || !document.mode)}
            current={outline.current}
            collapsed={outline.collapsed}
            onToggle={outline.toggle}
            collapseAll={outline.collapseAll}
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

  const settingsPage = translation.settingsOpen
    ? 'translation'
    : appearanceOpen
      ? 'appearance'
      : null;
  const folderName = document?.displayPath?.split(/[\\/]/).at(-2);
  const saveStatus = documents.dirty ? '未保存' : document?.fileId ? '已保存' : '新建文档';

  return (
    <div className="workspace" ref={frame}>
      <div className="workspace__body">
        <button
          type="button"
          className="workspace__dismiss-overlay"
          aria-label={visibleOverlay ? `关闭${SIDEBAR_LABELS[visibleOverlay]}` : undefined}
          data-visible={visibleOverlay !== null || undefined}
          aria-hidden={visibleOverlay === null || undefined}
          tabIndex={-1}
          onClick={() => {
            if (visibleOverlay) closeSidebar(visibleOverlay);
          }}
        />
        {renderSidebar('file-tree')}
        <section className="workspace__center" aria-label="工作区">
          <header className="workspace__toolbar">
            <IconButton
              ref={fileTreeToggle}
              icon="file-tree"
              label="文件树"
              aria-controls={treeVisible ? 'workspace-file-tree' : undefined}
              aria-expanded={treeVisible}
              onClick={() => sidebars.toggle('file-tree')}
            />
            <div className="workspace__identity">
              <span
                className="workspace__filename"
                title={document?.displayPath ?? document?.title}
              >
                {document?.title ?? '灯下 Markdown'}
              </span>
              {document && (
                <span className="workspace__crumb">
                  {document.restored
                    ? '已恢复草稿'
                    : folderName || (!document.fileId ? '未存到磁盘' : '')}
                </span>
              )}
            </div>
            {document && (
              <div className="workspace__document-actions" inert={visibleOverlay !== null}>
                <DocumentControls
                  mode={activeMode ?? null}
                  disabled={saveDisabled}
                  open={() => void actions.open()}
                  openFolder={() => void chooseFolder()}
                  save={() => actions.saveActive()}
                  saveAs={() => actions.saveActive(true)}
                  switchMode={() => void actions.switchMode()}
                  insertTable={() => getEditor()?.insertTable()}
                  preview={{
                    visible: previewTab === activeId,
                    toggle: () => setPreviewTab(previewTab === activeId ? null : activeId),
                  }}
                  bilingual={
                    translationGateway
                      ? {
                          enabled: translation.enabled,
                          toggle: (button) => {
                            settingsTrigger.current = button;
                            translation.toggle();
                          },
                        }
                      : undefined
                  }
                />
              </div>
            )}
            <IconButton
              icon="settings"
              label="设置"
              onClick={(event) => {
                settingsTrigger.current = event.currentTarget;
                selectSettings('appearance');
              }}
            />
            <IconButton
              ref={outlineToggle}
              icon="outline"
              label="大纲"
              aria-controls={outlineVisible ? 'workspace-outline' : undefined}
              aria-expanded={outlineVisible}
              onClick={() => sidebars.toggle('outline')}
            />
          </header>
          <div className="workspace__editing" inert={visibleOverlay !== null}>
            <DocumentTabs
              tabs={state.tabs.map((tab) => ({ ...tab, dirty: isDirty(tab) }))}
              activeTabId={activeId}
              disabled={actions.blocked}
              activate={actions.activate}
              close={actions.closeTab}
              create={createDocument}
            />
            {translation.current && (
              <TranslationStatus
                status={translation.current}
                composing={composing}
                retry={translation.retryFailed}
              />
            )}
            <main
              className="workspace__editor auto-scrollbar"
              aria-label="编辑区"
              aria-busy={state.pendingTabId !== null}
              ref={editorArea}
              {...editorScrollbar}
              onScroll={(event) => {
                editorScrollbar.onScroll(event);
                request();
                outline.locate();
              }}
            >
              {document ? (
                <>
                  {documents.notice && (
                    <Notice kind="error">
                      {documents.notice}{' '}
                      {document.fileId && (
                        <Button
                          onClick={() => void actions.reviewDisk()}
                          disabled={actions.blocked}
                        >
                          核对磁盘版本
                        </Button>
                      )}
                    </Notice>
                  )}
                  <div
                    className="workspace__document"
                    {...documentLinks}
                    role="tabpanel"
                    id="active-document"
                    aria-labelledby={`tab-${document.tabId}`}
                    inert={state.pendingTabId !== null}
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
                  </div>
                </>
              ) : (
                <div className="workspace__reading">
                  <Welcome
                    starting={starting}
                    disabled={actions.blocked}
                    openLabel={openLabel}
                    notice={documents.notice}
                    create={createDocument}
                    open={() => void actions.open()}
                    openFolder={() => void chooseFolder()}
                  />
                </div>
              )}
            </main>
            {document && (
              <footer className="workspace__status">
                <span data-state={documents.dirty ? 'dirty' : undefined}>
                  <span className="workspace__status-dot" />
                  {saveStatus}
                </span>
                <span>
                  {activeMode === 'source' ? 'Markdown 源码' : 'Markdown'}{' '}
                  <span aria-hidden="true">·</span> UTF-8
                </span>
              </footer>
            )}
          </div>
        </section>
        {renderSidebar('outline')}
      </div>
      <SettingsDialog
        page={settingsPage}
        busy={settingsBusy}
        hasTranslation={!!translationGateway}
        selectPage={selectSettings}
        onClose={() => {
          setAppearanceOpen(false);
          translation.closeSettings();
          settingsTrigger.current?.focus();
        }}
      >
        {settingsPage === 'appearance' && <AppearancePanel appearance={appearance} state={theme} />}
        {settingsPage === 'translation' && translationGateway && (
          <TranslationSettingsPanel
            key={translation.settings ? 'ready' : 'reading'}
            gateway={translationGateway}
            settings={translation.settings}
            error={translation.error}
            retry={translation.retry}
            onSave={translation.apply}
            onBusyChange={setSettingsBusy}
          />
        )}
      </SettingsDialog>
      {translation.consent && translation.settings && (
        <TranslationConsentDialog
          destination={translation.settings.baseUrl}
          onConfirm={translation.confirm}
          onClose={translation.closeConsent}
        />
      )}
      <DocumentDecisionDialog
        decision={actions.decision}
        canSaveTab={state.pendingTabId === null && (document?.editorReady ?? false)}
        onClose={actions.resolve}
      />
    </div>
  );
}
