import { useTranslation } from 'react-i18next';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { message, renderMessage } from '../../i18n';
import {
  displayDocumentTitle,
  documentErrorMessage,
  isDirty,
  useDocumentSession,
} from '../../features/documents';
import {
  LinkAddressDialog,
  OutlinePanel,
  SourcePreview,
  recoveryContent,
  useDocumentOutline,
  type EditorMode,
  type EditorSurfaceHandle,
  type LinkEdit,
} from '../../features/editor';
import {
  displayTranslationLanguage,
  TranslationConsentDialog,
  TranslationDetails,
  TranslationFootnote,
  TranslationProgress,
} from '../../features/translation';
import {
  DocumentTabs,
  FileTree,
  FolderSearchDialog,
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
  type DesktopSettingsWindow,
  type DocumentFiles,
  type FolderEntry,
  type SettingsPage,
  type TranslationGateway,
  type WorkspaceCommand,
} from '../../platform/contract';
import { useAutoHideScrollbar } from '../../ui/navigation';
import { Button, IconButton, Notice } from '../../ui/primitives';
import type { Appearance } from '../appearance';
import { useDocumentActions } from '../commands/use-document-actions';
import { useDocumentLinks } from '../commands/use-document-links';
import { useTranslationWorkspace } from '../commands/use-translation-workspace';
import type { Localization } from '../localization';
import { LocalSettings } from '../settings';
import { DocumentControls } from './document-controls';
import { DocumentDecisionDialog } from './document-decision';
import { DocumentPane } from './document-pane';
import { retainedEditorTabs } from './retained-editor-tabs';
import { useWorkspaceEvents, useWorkspaceStartup } from './use-workspace-lifecycle';
import { Welcome } from './welcome';

import './workspace.css';
import './dialogs.css';

interface WorkspaceProps {
  appearance: Appearance;
  localization: Localization;
  files: DocumentFiles;
  copyText: DesktopHost['copyText'];
  translationGateway: TranslationGateway | null;
  onMenuCommand: DesktopHost['onMenuCommand'];
  settingsWindow?: DesktopSettingsWindow;
  titleBarOverlay?: boolean;
  browserPreview: boolean;
}

export function Workspace({
  appearance,
  localization,
  files,
  copyText,
  translationGateway,
  onMenuCommand,
  settingsWindow,
  titleBarOverlay,
  browserPreview,
}: WorkspaceProps) {
  const { t, i18n } = useTranslation();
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
  const [localSettings, setLocalSettings] = useState<SettingsPage | null>(null);
  const [linkEdit, setLinkEdit] = useState<LinkEdit | null>(null);
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const bilingualButton = useRef<HTMLButtonElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const searchOpenedFile = useRef(false);
  const [translationDetails, setTranslationDetails] = useState<{
    key: string;
    open: boolean;
  } | null>(null);
  const fileTreeToggle = useRef<HTMLButtonElement>(null);
  const outlineToggle = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useSidebarPreferences();
  const sidebars = useSidebarLayout(frame, expanded, setExpanded);
  const tree = useFileTree(files);
  const searchRoots = useMemo(() => tree.folders.map(({ root }) => root), [tree.folders]);
  const { restore: restoreTree } = tree;
  const { generation, starting } = useWorkspaceStartup({
    files,
    restore,
    restoreTree,
    setExpanded,
    setNotice,
  });
  const translation = useTranslationWorkspace({
    document,
    tabs: state.tabs,
    gateway: translationGateway,
    composing,
    getEditor,
    openSettings: () => openSettings('translation'),
  });
  const { deferPresentation } = translation;
  const compositionChanged = useCallback(
    (active: boolean) => {
      appearance.setComposing(active);
      localization.setComposing(active);
      if (active) deferPresentation();
      setComposing(active);
    },
    [appearance, deferPresentation, localization],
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
      .catch((error) => setNotice(documentErrorMessage(toDesktopError(error).code)));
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
    edit: editLink,
  });

  function editLink(anchor?: HTMLAnchorElement) {
    if (
      starting ||
      actions.blocked ||
      composing ||
      document?.mode !== 'visual' ||
      window.document.querySelector('dialog:modal')
    )
      return false;
    const edit = getEditor()?.beginLinkEdit(anchor);
    if (!edit) {
      if (!anchor) setNotice(message('editor.linkSelectionRequired'));
      return false;
    }
    setLinkEdit(edit);
    return true;
  }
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
      setNotice(message('workspace.finishBeforeClose'));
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
        setNotice(message('workspace.changedBeforeClose'));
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
  const retainedTabs = useMemo(
    () => retainedEditorTabs(state.tabs, activeId, state.pendingTabId),
    [state.tabs, activeId, state.pendingTabId],
  );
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
      localSettings ||
      translation.consent ||
      searchVisible ||
      window.document.querySelector('dialog:modal')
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
      case 'open-settings':
        openSettings('appearance');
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
        getEditor()?.runHistory(command);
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
    if (
      key === 'k' &&
      !event.shiftKey &&
      event.target instanceof Element &&
      event.target.closest('.editor-surface') &&
      document?.mode === 'visual'
    ) {
      event.preventDefault();
      const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
      editLink(anchor ?? undefined);
      return;
    }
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
      ',': event.shiftKey ? undefined : 'open-settings',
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
      setNotice({ ...documentErrorMessage(failure.error.code), subject: failure.displayPath });
    }
    if (!batch.folders.length) return;
    tree.add(batch.folders);
    if (!sidebars.inline['file-tree'] && sidebars.overlay !== 'file-tree')
      sidebars.toggle('file-tree');
  }

  function openSettings(page: SettingsPage) {
    if (!settingsWindow) {
      setLocalSettings(page);
      return;
    }
    void settingsWindow.open(page).catch((error) => {
      setNotice(documentErrorMessage(toDesktopError(error).code));
    });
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

  const openLabel = browserPreview ? t('workspace.openSample') : t('common.openFile');
  const saveDisabled = !document?.editorReady || actions.blocked;
  const translationControlsDisabled = saveDisabled || composing;
  const translationLanguage = displayTranslationLanguage(
    translation.settings?.targetLanguage ?? '',
    i18n.resolvedLanguage,
  );
  const translationStatus = translation.current;
  const translationPhase = translationStatus?.stopped
    ? 'stopped'
    : translationStatus?.pending
      ? 'translating'
      : translationStatus?.failedParagraphs.length
        ? 'failed'
        : 'complete';
  const detailsKey =
    translationStatus && JSON.stringify([translationStatus.scope, translationPhase]);
  const requestedDetails = !!detailsKey && translationDetails?.key === detailsKey;
  const detailsOpen =
    !!detailsKey &&
    visibleOverlay === null &&
    (requestedDetails
      ? translationDetails.open
      : translationPhase === 'complete' || translationPhase === 'stopped');

  const folderName = document?.displayPath?.split(/[\\/]/).at(-2);
  const saveStatus = documents.dirty
    ? t('common.unsaved')
    : document?.fileId
      ? t('common.saved')
      : t('common.newDocument');
  const documentTitle = document ? displayDocumentTitle(document, t) : t('common.appName');
  const dragRegion = titleBarOverlay ? '' : undefined;

  return (
    <div className="workspace" data-title-bar-overlay={titleBarOverlay || undefined} ref={frame}>
      <header className="workspace__toolbar" data-tauri-drag-region={dragRegion}>
        <IconButton
          ref={fileTreeToggle}
          icon="file-tree"
          label={t('workspace.fileTree')}
          aria-controls={treeVisible ? 'workspace-file-tree' : undefined}
          aria-expanded={treeVisible}
          onClick={() => sidebars.toggle('file-tree')}
        />
        <div className="workspace__identity" data-tauri-drag-region={dragRegion}>
          <span
            className="workspace__filename"
            data-tauri-drag-region={dragRegion}
            title={document?.displayPath ?? documentTitle}
          >
            {documentTitle}
          </span>
          {document && (
            <span className="workspace__crumb" data-tauri-drag-region={dragRegion}>
              {document.restored
                ? t('workspace.restoredDraft')
                : folderName || (!document.fileId ? t('workspace.notOnDisk') : '')}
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
              editLink={() => editLink()}
              preview={{
                visible: previewTab === activeId,
                toggle: () => setPreviewTab(previewTab === activeId ? null : activeId),
              }}
              translationProgress={
                translation.current && (
                  <TranslationProgress
                    status={translation.current}
                    disabled={translationControlsDisabled}
                    onStop={() => {
                      bilingualButton.current?.focus();
                      translation.stop();
                    }}
                    onRetry={() => {
                      bilingualButton.current?.focus();
                      translation.retryFailed();
                    }}
                  />
                )
              }
              bilingual={
                translationGateway
                  ? {
                      language: translation.enabled ? translationLanguage : null,
                      buttonRef: bilingualButton,
                      disabled: translationControlsDisabled,
                      detailsOpen,
                      activate: (button) => {
                        if (translation.enabled) {
                          if (detailsKey)
                            setTranslationDetails({ key: detailsKey, open: !detailsOpen });
                        } else {
                          setTranslationDetails(null);
                          settingsTrigger.current = button;
                          translation.toggle();
                        }
                      },
                    }
                  : undefined
              }
            />
          </div>
        )}
        <div className="workspace__utilities" role="group" aria-label={t('workspace.actions')}>
          <IconButton
            ref={searchButton}
            icon="search"
            label={t('workspace.search')}
            aria-haspopup="dialog"
            disabled={starting || actions.blocked}
            onClick={() => {
              searchOpenedFile.current = false;
              setSearchVisible(true);
            }}
          />
          <IconButton
            ref={outlineToggle}
            icon="outline"
            label={t('workspace.outline')}
            aria-controls={outlineVisible ? 'workspace-outline' : undefined}
            aria-expanded={outlineVisible}
            onClick={() => sidebars.toggle('outline')}
          />
          <IconButton
            icon="gear"
            label={t('common.settings')}
            onClick={(event) => {
              settingsTrigger.current = event.currentTarget;
              openSettings('appearance');
            }}
          />
        </div>
      </header>
      <div className="workspace__body">
        <button
          type="button"
          className="workspace__dismiss-overlay"
          aria-label={
            visibleOverlay
              ? t('workspace.closeSidebar', { sidebar: t(SIDEBAR_LABELS[visibleOverlay]) })
              : undefined
          }
          data-visible={visibleOverlay !== null || undefined}
          aria-hidden={visibleOverlay === null || undefined}
          tabIndex={-1}
          onClick={() => {
            if (visibleOverlay) closeSidebar(visibleOverlay);
          }}
        />
        {renderSidebar('file-tree')}
        <section className="workspace__center" aria-label={t('workspace.region')}>
          <div className="workspace__editing" inert={visibleOverlay !== null}>
            <DocumentTabs
              tabs={state.tabs.map((tab) => ({
                ...tab,
                title: displayDocumentTitle(tab, t),
                dirty: isDirty(tab),
              }))}
              activeTabId={activeId}
              pendingTabId={state.pendingTabId}
              disabled={actions.blocked}
              activate={actions.activate}
              close={actions.closeTab}
              create={createDocument}
            />
            {detailsOpen && detailsKey && translationStatus && translation.settings && (
              <TranslationDetails
                status={translationStatus}
                language={translationLanguage}
                model={translation.settings.model}
                trigger={bilingualButton}
                focusOnOpen={requestedDetails}
                disabled={translationControlsDisabled}
                onDismiss={() => setTranslationDetails({ key: detailsKey, open: false })}
                onSettings={() => {
                  settingsTrigger.current = bilingualButton.current;
                  setTranslationDetails({ key: detailsKey, open: false });
                  openSettings('translation');
                }}
                onResume={() => {
                  bilingualButton.current?.focus();
                  translation.resume();
                }}
                onTurnOff={() => {
                  bilingualButton.current?.focus();
                  translation.toggle();
                }}
              />
            )}
            <main
              className="workspace__editor auto-scrollbar"
              aria-label={t('workspace.editorRegion')}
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
                      {renderMessage(t, documents.notice)}{' '}
                      {document.fileId && (
                        <Button
                          onClick={() => void actions.reviewDisk()}
                          disabled={actions.blocked}
                        >
                          {t('documents.reviewDisk')}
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
                      <Notice kind="info">
                        {renderMessage(t, documentErrorMessage(document.issue))}
                      </Notice>
                    )}
                    {state.tabs
                      .filter((tab) => tab.visited)
                      .map((tab) => (
                        <DocumentPane
                          key={`${tab.tabId}:${tab.editorVersion}`}
                          tab={tab}
                          active={tab.tabId === activeId}
                          retained={retainedTabs.has(tab.tabId)}
                          register={register}
                          markEdited={documents.markEdited}
                          copyText={copyText}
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
                    files={files}
                    create={createDocument}
                    open={() => void actions.open()}
                    openFolder={() => void chooseFolder()}
                    openRecent={async (id) => {
                      const opened = await actions.openRecentFile(id);
                      if (opened) focusOpenedDocument.current = true;
                      return opened;
                    }}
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
                <div className="workspace__status-meta">
                  {translation.current && (
                    <TranslationFootnote
                      status={translation.current}
                      language={translationLanguage}
                    />
                  )}
                  <span>
                    {activeMode === 'source' ? t('editor.markdownSource') : 'Markdown'}{' '}
                    <span aria-hidden="true">·</span> UTF-8
                  </span>
                </div>
              </footer>
            )}
          </div>
        </section>
        {renderSidebar('outline')}
      </div>
      {!settingsWindow && (
        <LocalSettings
          page={localSettings}
          selectPage={setLocalSettings}
          appearance={appearance}
          localization={localization}
          gateway={translationGateway}
          onClose={() => {
            setLocalSettings(null);
            settingsTrigger.current?.focus();
          }}
        />
      )}
      {searchVisible && (
        <FolderSearchDialog
          folders={searchRoots}
          files={files}
          disabled={starting || actions.blocked}
          onChooseFolder={chooseFolder}
          onOpen={async ({ folderId, entry }) => {
            searchOpenedFile.current = await actions.openTreeFile(folderId, entry);
            return searchOpenedFile.current;
          }}
          onClose={() => {
            setSearchVisible(false);
            if (searchOpenedFile.current) {
              const editor = getEditor();
              if (editor?.ready()) editor.focus();
              else focusOpenedDocument.current = true;
            } else {
              searchButton.current?.focus();
            }
          }}
        />
      )}
      {translation.consent && translation.settings && document && (
        <TranslationConsentDialog
          title={documentTitle}
          wordCount={translation.consent.wordCount}
          destination={translation.settings.baseUrl}
          model={translation.settings.model}
          language={translationLanguage}
          onConfirm={translation.confirm}
          onClose={translation.closeConsent}
          onSettings={() => openSettings('translation')}
        />
      )}
      {linkEdit && <LinkAddressDialog edit={linkEdit} onClose={() => setLinkEdit(null)} />}
      <DocumentDecisionDialog
        decision={actions.decision}
        canSaveTab={state.pendingTabId === null && (document?.editorReady ?? false)}
        onClose={actions.resolve}
      />
    </div>
  );
}
