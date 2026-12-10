import { useState } from 'react';

import { message } from '../../i18n';
import { isDirty, type useDocumentSession } from '../../features/documents';
import type { EditorSurfaceHandle } from '../../features/editor';
import type { DocumentFiles, FileSnapshot, FolderEntry, OpenBatch } from '../../platform/contract';

interface SaveIntent {
  tabId: string;
  saveAs: boolean;
  closeAfter: boolean;
}

export type DocumentDecision =
  | { type: 'close-tab'; tabId: string; title: string; fileId: string | null }
  | { type: 'close-workspace' }
  | { type: 'replace'; token: number; file: FileSnapshot; candidate: string; intent: SaveIntent }
  | { type: 'review'; original: string | null; candidate: string; intent: SaveIntent }
  | { type: 'recover-source'; original: string | null; candidate: string }
  | {
      type: 'disk-conflict';
      tabId: string;
      revision: number;
      file: FileSnapshot;
      candidate: string;
    };

export type DecisionResult = 'cancel' | 'confirm' | 'discard' | 'save';

interface DocumentActionOptions {
  files: DocumentFiles;
  documents: ReturnType<typeof useDocumentSession>;
  getEditor(tabId?: string): EditorSurfaceHandle | null;
  freeze(): boolean;
  finishClose(): void;
  composing: boolean;
}

export function useDocumentActions({
  files,
  documents,
  getEditor,
  freeze,
  finishClose,
  composing,
}: DocumentActionOptions) {
  const [decision, setDecision] = useState<DocumentDecision | null>(null);
  const [switching, setSwitching] = useState(false);
  const blocked =
    composing ||
    switching ||
    documents.busy ||
    documents.state.pendingTabId !== null ||
    decision !== null;

  function addFiles(batch: OpenBatch) {
    freeze();
    documents.addFiles(batch);
  }

  function create() {
    if (blocked) return false;
    freeze();
    return documents.addUntitled();
  }

  async function open() {
    if (blocked) return;
    const batch = await documents.run(() => files.chooseFiles());
    if (batch) addFiles(batch);
  }

  async function openTreeFile(folderId: string, item: FolderEntry) {
    if (blocked) return false;
    const file = await documents.run(() => files.openFolderFile(folderId, item.path));
    if (!file) return false;
    addFiles({ files: [file], failures: [] });
    return true;
  }

  async function openRecentFile(id: string) {
    if (blocked) return false;
    const file = await documents.run(() => files.openRecentFile(id));
    if (!file) return false;
    addFiles({ files: [file], failures: [] });
    return true;
  }

  function activate(tabId: string) {
    if (blocked || tabId === documents.getState().activeTabId) return;
    freeze();
    documents.activate(tabId);
  }

  function closeTab(tabId: string) {
    if (blocked) return;
    const tab = documents.getState().tabs.find((item) => item.tabId === tabId);
    if (!tab) return;
    if (isDirty(tab)) {
      activate(tabId);
      setDecision({ type: 'close-tab', tabId, title: tab.title, fileId: tab.fileId });
    } else {
      documents.remove(tabId);
    }
  }

  function saveActive(saveAs = false) {
    const tabId = documents.getState().activeTabId;
    if (!blocked && tabId) prepareSave({ tabId, saveAs, closeAfter: false });
  }

  function prepareSave(intent: SaveIntent) {
    const tab = documents.getState().tabs.find((item) => item.tabId === intent.tabId);
    const snapshot = getEditor(intent.tabId)?.capture();
    if (!tab || !snapshot) {
      documents.setNotice(message('documents.finishBeforeSave'));
      return;
    }
    if (!snapshot.safeToSave || snapshot.needsFormatReview) {
      const sources = { original: tab.savedMarkdown, candidate: snapshot.markdown };
      setDecision(
        snapshot.safeToSave
          ? { type: 'review', ...sources, intent }
          : { type: 'recover-source', ...sources },
      );
      return;
    }
    void save(intent, snapshot.markdown);
  }

  async function save(intent: SaveIntent, markdown: string, replaceToken?: number) {
    const result = await documents.save(intent.tabId, markdown, intent.saveAs, replaceToken);
    if (!result) return;
    if (typeof result === 'object') {
      setDecision({
        type: 'replace',
        token: result.token,
        file: result.target,
        candidate: markdown,
        intent,
      });
      return;
    }
    getEditor(intent.tabId)?.confirmSavedMarkdown(markdown);
    const tab = documents.getState().tabs.find((item) => item.tabId === intent.tabId);
    if (intent.closeAfter && tab && !isDirty(tab)) documents.remove(intent.tabId);
  }

  async function reviewDisk() {
    const tab = documents.document;
    if (blocked || !tab?.fileId) return;
    const fileId = tab.fileId;
    const file = await documents.run(() => files.readFile(fileId));
    if (!file) return;
    const latest = documents.getState().tabs.find((item) => item.tabId === tab.tabId);
    if (!latest) return;
    const snapshot = getEditor(tab.tabId)?.capture();
    if (latest.markdown !== null && !snapshot) {
      documents.setNotice(message('documents.finishBeforeReview'));
      return;
    }
    setDecision({
      type: 'disk-conflict',
      tabId: tab.tabId,
      revision: latest.revision,
      file,
      candidate: snapshot?.markdown ?? '',
    });
  }

  async function reloadDisk(decision: Extract<DocumentDecision, { type: 'disk-conflict' }>) {
    const file = await documents.run(() => files.readFile(decision.file.fileId));
    if (!file) return;
    if (file.version !== decision.file.version) {
      documents.setNotice(message('documents.diskChangedAgain'));
      return;
    }
    const latest = documents.getState().tabs.find((item) => item.tabId === decision.tabId);
    if (
      !latest ||
      latest.revision !== decision.revision ||
      (latest.markdown !== null && !getEditor(decision.tabId)?.capture())
    ) {
      documents.setNotice(message('documents.changedBeforeReload'));
      return;
    }
    documents.reload(decision.tabId, file);
  }

  function resolve(result: DecisionResult) {
    setDecision(null);
    if (!decision || result === 'cancel') return;
    switch (decision.type) {
      case 'close-tab':
        if (result === 'discard') documents.remove(decision.tabId);
        if (result === 'save')
          prepareSave({ tabId: decision.tabId, closeAfter: true, saveAs: false });
        break;
      case 'review': {
        const current = getEditor(decision.intent.tabId)?.capture();
        if (current?.safeToSave && current.markdown === decision.candidate)
          void save(decision.intent, current.markdown);
        else documents.setNotice(message('documents.changedBeforeSave'));
        break;
      }
      case 'replace': {
        const current = getEditor(decision.intent.tabId)?.capture();
        if (current?.safeToSave && current.markdown === decision.candidate)
          void save(decision.intent, current.markdown, decision.token);
        else documents.setNotice(message('documents.changedBeforeSaveAs'));
        break;
      }
      case 'disk-conflict':
        void reloadDisk(decision);
        break;
      case 'close-workspace':
        finishClose();
        break;
      case 'recover-source':
        break;
    }
  }

  async function switchMode() {
    const editor = getEditor();
    if (!editor || blocked) return;
    documents.setNotice(null);
    setSwitching(true);
    try {
      if (!(await editor.switchMode()))
        documents.setNotice(message('documents.finishBeforeSwitch'));
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      switch (reason) {
        case 'source-only-markdown':
          documents.setNotice(message('documents.keptSource'));
          break;
        case 'document-changed-during-switch':
          documents.setNotice(message('documents.changedBeforeSwitch'));
          break;
        case 'unsafe-visual-markdown':
        case 'format-review-required':
          saveActive();
          break;
        default:
          console.error('Editor mode switch failed', error);
          documents.setNotice(message('documents.cannotSwitch'));
      }
    } finally {
      setSwitching(false);
    }
  }

  return {
    blocked,
    switching,
    decision,
    resolve,
    addFiles,
    create,
    activate,
    closeTab,
    open,
    openTreeFile,
    openRecentFile,
    saveActive,
    reviewDisk,
    switchMode,
    confirmCloseWorkspace: () => setDecision({ type: 'close-workspace' }),
  };
}
