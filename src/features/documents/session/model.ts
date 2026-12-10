import { type i18n } from '../../../i18n';
import type {
  DocumentMode,
  DesktopErrorCode,
  FileSnapshot,
  RestoredTab,
  SourcePosition,
  WorkspaceDraft,
  VisualRecovery,
} from '../../../platform/contract';

export interface DocumentTab {
  tabId: string;
  editorVersion: number;
  visited: boolean;
  visitOrder: number;
  editorReady: boolean;
  editorFailed: boolean;
  fileId: string | null;
  title: string;
  displayPath: string | null;
  markdown: string | null;
  visualRecovery?: VisualRecovery;
  savedMarkdown: string | null;
  version: string | null;
  revision: number;
  savedRevision: number;
  mode: DocumentMode | null;
  initialPosition: SourcePosition;
  issue: DesktopErrorCode | null;
  restored: boolean;
}

export interface DocumentState {
  tabs: DocumentTab[];
  activeTabId: string | null;
  pendingTabId: string | null;
}

export interface TabBookmark {
  position: SourcePosition;
  draft: WorkspaceDraft | null;
}

export function documentName(path: string): string {
  return path.split(/[\\/]/).at(-1) || path;
}

const RECOVERY_TITLE_SUFFIX = '（恢复草稿）';
const UNTITLED_TITLE = /^(?:未命名|Untitled)(?: (\d+))?$/;

export function displayDocumentTitle(
  tab: Pick<DocumentTab, 'title' | 'fileId'>,
  t: typeof i18n.t,
): string {
  if (tab.fileId) return tab.title;
  const unnamed = UNTITLED_TITLE.exec(tab.title);
  if (unnamed) {
    return unnamed[1]
      ? t('documents.numberedUntitled', { number: unnamed[1] })
      : t('documents.untitled');
  }
  if (tab.title.endsWith(RECOVERY_TITLE_SUFFIX)) {
    return t('documents.recoveredTitle', {
      title: tab.title.slice(0, -RECOVERY_TITLE_SUFFIX.length),
    });
  }
  return tab.title === '恢复草稿' ? t('workspace.restoredDraft') : tab.title;
}

export function suggestedDocumentTitle(tab: DocumentTab, t: typeof i18n.t): string {
  if (!tab.fileId && tab.title.endsWith(RECOVERY_TITLE_SUFFIX)) {
    return tab.title.slice(0, -RECOVERY_TITLE_SUFFIX.length);
  }
  return displayDocumentTitle(tab, t);
}

export function fromFile(file: FileSnapshot, tabId: string = crypto.randomUUID()): DocumentTab {
  return {
    tabId,
    editorVersion: 0,
    visited: false,
    visitOrder: 0,
    editorReady: false,
    editorFailed: false,
    fileId: file.fileId,
    title: documentName(file.displayPath),
    displayPath: file.displayPath,
    markdown: file.markdown,
    savedMarkdown: file.markdown,
    version: file.version,
    revision: 0,
    savedRevision: 0,
    mode: null,
    initialPosition: { offset: 0, scrollTop: 0 },
    issue: null,
    restored: false,
  };
}

export function fromRestored(tab: RestoredTab): DocumentTab {
  const draft = tab.draft;
  return {
    tabId: tab.tabId,
    editorVersion: 0,
    visited: false,
    visitOrder: 0,
    editorReady: false,
    editorFailed: false,
    fileId: tab.fileId,
    title: tab.file ? documentName(tab.file.displayPath) : tab.title,
    displayPath: tab.file?.displayPath ?? null,
    markdown: draft?.markdown ?? tab.file?.markdown ?? (!tab.fileId && !tab.issue ? '' : null),
    visualRecovery: draft?.visualRecovery,
    savedMarkdown: tab.file?.markdown ?? null,
    version: tab.file?.version ?? null,
    revision: draft ? Math.max(1, draft.editRevision) : 0,
    savedRevision: 0,
    mode: tab.mode,
    initialPosition: tab.position,
    issue: tab.issue,
    restored: !!draft,
  };
}

export function isDirty(tab: DocumentTab): boolean {
  return tab.revision !== tab.savedRevision;
}
