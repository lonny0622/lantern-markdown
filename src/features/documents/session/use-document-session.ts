import { useCallback, useRef, useState } from 'react';

import { i18n, message, type UiMessage } from '../../../i18n';
import {
  toDesktopError,
  type DocumentFiles,
  type DocumentMode,
  type FileSnapshot,
  type OpenBatch,
  type SourcePosition,
  type SaveAsOutcome,
  type WorkspaceRestoration,
  type WorkspaceDraftContent,
} from '../../../platform/contract';
import { documentErrorMessage } from './errors';
import {
  displayDocumentTitle,
  documentName,
  fromFile,
  fromRestored,
  isDirty,
  suggestedDocumentTitle,
  type DocumentState,
  type DocumentTab,
  type TabBookmark,
} from './model';

const MAX_WORKSPACE_TABS = 128;

function selectTab(state: DocumentState, tabId: string | null): DocumentState {
  const target = state.tabs.find((tab) => tab.tabId === tabId);
  const visitOrder = 1 + state.tabs.reduce((latest, tab) => Math.max(latest, tab.visitOrder), 0);
  const hasCurrent = state.tabs.some((tab) => tab.tabId === state.activeTabId);
  // 预先创建目标编辑器。加载期间保留当前文档的视图和滚动位置。
  const pending =
    hasCurrent &&
    target &&
    target.tabId !== state.activeTabId &&
    target.markdown !== null &&
    !target.editorReady &&
    !target.editorFailed;
  return {
    activeTabId: pending ? state.activeTabId : tabId,
    pendingTabId: pending ? target.tabId : null,
    tabs: state.tabs.map((tab) => (tab === target ? { ...tab, visited: true, visitOrder } : tab)),
  };
}

export function useDocumentSession(files: DocumentFiles) {
  const current = useRef<DocumentState>({ tabs: [], activeTabId: null, pendingTabId: null });
  const [state, setState] = useState(current.current);
  const bookmarks = useRef(new Map<string, TabBookmark>());
  const [notice, setNotice] = useState<UiMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);

  const update = useCallback((change: (present: DocumentState) => DocumentState) => {
    current.current = change(current.current);
    setState(current.current);
  }, []);

  const updateTab = useCallback(
    (tabId: string, change: (tab: DocumentTab) => DocumentTab) => {
      update((state) => ({
        ...state,
        tabs: state.tabs.map((tab) => (tab.tabId === tabId ? change(tab) : tab)),
      }));
    },
    [update],
  );

  const restore = useCallback(
    (snapshot: WorkspaceRestoration) => {
      bookmarks.current = new Map(
        snapshot.tabs.map((tab) => [tab.tabId, { position: tab.position, draft: tab.draft }]),
      );
      update(() =>
        selectTab(
          { tabs: snapshot.tabs.map(fromRestored), activeTabId: null, pendingTabId: null },
          snapshot.activeTabId,
        ),
      );
    },
    [update],
  );

  const markEdited = useCallback(
    (tabId: string) => updateTab(tabId, (tab) => ({ ...tab, revision: tab.revision + 1 })),
    [updateTab],
  );
  const setMode = useCallback(
    (tabId: string, mode: DocumentMode | null) => {
      update((present) => {
        const tabs = present.tabs.map((tab) =>
          tab.tabId === tabId
            ? {
                ...tab,
                mode: mode ?? tab.mode,
                editorReady: mode !== null,
                editorFailed: mode === null,
              }
            : tab,
        );
        return present.pendingTabId === tabId
          ? { tabs, activeTabId: tabId, pendingTabId: null }
          : { ...present, tabs };
      });
    },
    [update],
  );

  function addFiles(batch: OpenBatch) {
    if (batch.failures.length) {
      const first = batch.failures[0]!;
      setNotice({
        ...documentErrorMessage(first.error.code),
        subject: documentName(first.displayPath),
      });
    }
    if (!batch.files.length) return;
    let limitReached = false;
    update((present) => {
      const tabs = [...present.tabs];
      let first: string | null = null;
      for (const file of batch.files) {
        const index = tabs.findIndex((tab) => tab.fileId === file.fileId);
        const existing = tabs[index];
        if (!existing && tabs.length >= MAX_WORKSPACE_TABS) {
          limitReached = true;
          continue;
        }
        if (existing && existing.markdown === null)
          tabs[index] = {
            ...fromFile(file, existing.tabId),
            editorVersion: existing.editorVersion + 1,
          };
        const opened = existing ?? fromFile(file);
        if (!existing) tabs.push(opened);
        first ??= opened.tabId;
      }
      return first ? selectTab({ ...present, tabs }, first) : present;
    });
    if (limitReached) setNotice(message('documents.tabLimit', { limit: MAX_WORKSPACE_TABS }));
  }

  function addUntitled() {
    if (current.current.tabs.length >= MAX_WORKSPACE_TABS) {
      setNotice(message('documents.tabLimit', { limit: MAX_WORKSPACE_TABS }));
      return false;
    }
    const titles = new Set(current.current.tabs.map((tab) => displayDocumentTitle(tab, i18n.t)));
    let title = i18n.t('documents.untitled');
    for (let number = 2; titles.has(title); number++)
      title = i18n.t('documents.numberedUntitled', { number });
    const tab = fromRestored({
      tabId: crypto.randomUUID(),
      title,
      file: null,
      fileId: null,
      draft: null,
      issue: null,
      mode: null,
      position: { offset: 0, scrollTop: 0 },
    });
    update((present) => selectTab({ ...present, tabs: [...present.tabs, tab] }, tab.tabId));
    setNotice(null);
    return true;
  }

  function activate(tabId: string) {
    if (current.current.activeTabId === tabId) return;
    update((state) => {
      return state.tabs.some((tab) => tab.tabId === tabId) ? selectTab(state, tabId) : state;
    });
    setNotice(null);
  }

  function remove(tabId: string) {
    bookmarks.current.delete(tabId);
    update((state) => {
      const index = state.tabs.findIndex((tab) => tab.tabId === tabId);
      if (index < 0) return state;
      const tabs = state.tabs.filter((tab) => tab.tabId !== tabId);
      const activeTabId =
        state.activeTabId === tabId
          ? (tabs[Math.min(index, tabs.length - 1)]?.tabId ?? null)
          : state.activeTabId;
      return selectTab({ ...state, tabs }, activeTabId);
    });
  }

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    if (operation.current) return undefined;
    operation.current = true;
    setBusy(true);
    setNotice(null);
    try {
      return await action();
    } catch (error) {
      setNotice(documentErrorMessage(toDesktopError(error).code));
      return undefined;
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function save(
    tabId: string,
    markdown: string,
    saveAs: boolean,
    replaceToken?: number,
  ): Promise<boolean | Extract<SaveAsOutcome, { kind: 'replace' }>> {
    const tab = current.current.tabs.find((item) => item.tabId === tabId);
    if (!tab) return false;
    if (
      !tab.fileId &&
      current.current.tabs.filter((item) => item.fileId).length >= MAX_WORKSPACE_TABS
    ) {
      setNotice(message('documents.recoveryTabLimit'));
      return false;
    }
    const result = await run(async () => {
      const revision = tab.revision;
      if (saveAs || !tab.fileId || !tab.version) {
        const name = suggestedDocumentTitle(tab, i18n.t).replace(/[/\\]/g, '');
        if (replaceToken !== undefined) {
          const receipt = await files.replaceFile({
            token: replaceToken,
            markdown,
            editRevision: revision,
          });
          updateSaved(tabId, markdown, receipt.editRevision, receipt.file.version, receipt.file);
          return true;
        }
        const outcome = await files.saveAs({
          suggestedName: /\.(md|markdown|mdown|mkd|txt)$/i.test(name)
            ? name
            : `${name || i18n.t('documents.untitled')}.md`,
          openFileIds: current.current.tabs.flatMap((item) => (item.fileId ? [item.fileId] : [])),
          markdown,
          editRevision: revision,
        });
        if (!outcome) return false;
        if (outcome.kind === 'replace') return outcome;
        const { receipt } = outcome;
        updateSaved(tabId, markdown, receipt.editRevision, receipt.file.version, receipt.file);
        return true;
      }
      const fileId = tab.fileId;
      const expectedVersion = tab.version;
      try {
        const receipt = await files.saveFile({
          fileId,
          expectedVersion,
          markdown,
          editRevision: revision,
        });
        updateSaved(tabId, markdown, receipt.editRevision, receipt.version);
      } catch (error) {
        if (toDesktopError(error).code !== 'writeUncertain') throw error;
        const written = await files.readFile(fileId).catch(() => {
          throw error;
        });
        if (written.markdown !== markdown) throw error;
        const bookmark = bookmarks.current.get(tabId);
        if (bookmark?.draft) {
          bookmarks.current.set(tabId, {
            ...bookmark,
            draft: { ...bookmark.draft, baseVersion: written.version },
          });
        }
        updateTab(tabId, (current) => ({ ...current, version: written.version }));
        setNotice(message('documents.saveNeedsConfirmation'));
        return false;
      }
      return true;
    });
    return result ?? false;
  }

  function updateSaved(
    tabId: string,
    markdown: string,
    savedRevision: number,
    version: string,
    file?: FileSnapshot,
  ) {
    const bookmark = bookmarks.current.get(tabId);
    if (bookmark) {
      bookmarks.current.set(tabId, {
        position: bookmark.position,
        draft:
          bookmark.draft && bookmark.draft.editRevision > savedRevision
            ? { ...bookmark.draft, baseVersion: version }
            : null,
      });
    }
    updateTab(tabId, (tab) => ({
      ...tab,
      fileId: file?.fileId ?? tab.fileId,
      displayPath: file?.displayPath ?? tab.displayPath,
      title: file ? documentName(file.displayPath) : tab.title,
      savedMarkdown: markdown,
      savedRevision,
      version,
      issue: null,
      restored: false,
    }));
  }

  function reload(tabId: string, file: FileSnapshot) {
    bookmarks.current.delete(tabId);
    updateTab(tabId, (tab) => ({
      ...fromFile(file, tabId),
      editorVersion: tab.editorVersion + 1,
      visited: true,
      visitOrder: tab.visitOrder,
    }));
  }

  function remember(
    tabId: string,
    position: SourcePosition,
    content: WorkspaceDraftContent | null,
  ) {
    const tab = current.current.tabs.find((item) => item.tabId === tabId);
    if (!tab) return;
    const previous = bookmarks.current.get(tabId);
    const previousDraft = previous?.draft;
    const unchangedDraft =
      previousDraft?.editRevision === tab.revision &&
      previousDraft.baseVersion === tab.version &&
      previousDraft.markdown === content?.markdown &&
      previousDraft.visualRecovery === content?.visualRecovery;
    const draft = !isDirty(tab)
      ? null
      : content === null || unchangedDraft
        ? (previousDraft ?? null)
        : { editRevision: tab.revision, baseVersion: tab.version, ...content };
    bookmarks.current.set(tabId, { position, draft });
  }

  function checkpointTabs() {
    return current.current.tabs.map((tab) => ({
      tabId: tab.tabId,
      fileId: tab.fileId,
      title: tab.title,
      mode: tab.mode,
      position: bookmarks.current.get(tab.tabId)?.position ?? tab.initialPosition,
      draft: bookmarks.current.get(tab.tabId)?.draft ?? null,
    }));
  }

  const document = state.tabs.find((tab) => tab.tabId === state.activeTabId) ?? null;
  return {
    state,
    document,
    restore,
    activate,
    remove,
    notice,
    setNotice,
    busy,
    run,
    addFiles,
    addUntitled,
    markEdited,
    setMode,
    save,
    reload,
    remember,
    checkpointTabs,
    getState: () => current.current,
    hasDrafts: () =>
      current.current.tabs.every(
        (tab) =>
          !isDirty(tab) || bookmarks.current.get(tab.tabId)?.draft?.editRevision === tab.revision,
      ),
    getPosition: (tabId: string) => bookmarks.current.get(tabId)?.position,
    dirty: document !== null && isDirty(document),
  };
}
