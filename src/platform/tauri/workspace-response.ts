import {
  isDesktopErrorCode,
  type DocumentMode,
  type CheckpointReceipt,
  type FolderEntry,
  type FolderRoot,
  type OpenBatch,
  type OpenedFolders,
  type RestoredFolder,
  type RestoredTab,
  type WorkspaceDraft,
  type WorkspaceRestoration,
  type FileSnapshot,
  type SaveAsReceipt,
} from '../contract';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPath(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((part) => typeof part === 'string');
}

export function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isFile(value: unknown): value is FileSnapshot {
  return (
    isRecord(value) &&
    typeof value.fileId === 'string' &&
    typeof value.displayPath === 'string' &&
    typeof value.markdown === 'string' &&
    typeof value.version === 'string'
  );
}

export function isFolder(value: unknown): value is FolderRoot {
  return (
    isRecord(value) &&
    typeof value.folderId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.displayPath === 'string'
  );
}

export function isFolderEntry(value: unknown): value is FolderEntry {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    typeof value.displayPath === 'string' &&
    isPath(value.path) &&
    typeof value.directory === 'boolean'
  );
}

export function isOpenBatch(value: unknown): value is OpenBatch {
  return (
    isRecord(value) &&
    Array.isArray(value.files) &&
    value.files.every(isFile) &&
    isOpenFailures(value.failures)
  );
}

function isOpenFailures(value: unknown): value is OpenBatch['failures'] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isRecord(item) &&
        typeof item.displayPath === 'string' &&
        isRecord(item.error) &&
        isDesktopErrorCode(item.error.code) &&
        (item.error.retryAfterMs === null || isRevision(item.error.retryAfterMs)),
    )
  );
}

export function isOpenedFolders(value: unknown): value is OpenedFolders {
  return (
    isRecord(value) &&
    Array.isArray(value.folders) &&
    value.folders.every(isFolder) &&
    isOpenFailures(value.failures)
  );
}

function isMode(value: unknown): value is DocumentMode {
  return value === 'visual' || value === 'source';
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === 'string' || value === null;
}

function isDraft(value: unknown): value is WorkspaceDraft {
  return (
    isRecord(value) &&
    isRevision(value.editRevision) &&
    isNullableString(value.baseVersion) &&
    typeof value.markdown === 'string' &&
    (value.visualRecovery === undefined ||
      (isRecord(value.visualRecovery) &&
        isRevision(value.visualRecovery.editorSchemaVersion) &&
        typeof value.visualRecovery.documentJson === 'string' &&
        isRevision(value.visualRecovery.anchor) &&
        isRevision(value.visualRecovery.head)))
  );
}

function isRestoredTab(value: unknown): value is RestoredTab {
  return (
    isRecord(value) &&
    typeof value.tabId === 'string' &&
    typeof value.title === 'string' &&
    isNullableString(value.fileId) &&
    (value.file === null || (isFile(value.file) && value.file.fileId === value.fileId)) &&
    (value.mode === null || isMode(value.mode)) &&
    isRecord(value.position) &&
    isRevision(value.position.offset) &&
    isRevision(value.position.scrollTop) &&
    (value.draft === null || isDraft(value.draft)) &&
    (value.issue === null || isDesktopErrorCode(value.issue))
  );
}

function isRestoredFolder(value: unknown): value is RestoredFolder {
  return (
    isRecord(value) &&
    isFolder(value.root) &&
    typeof value.expanded === 'boolean' &&
    Array.isArray(value.expandedDirectories) &&
    value.expandedDirectories.every(isPath) &&
    (value.issue === null || isDesktopErrorCode(value.issue))
  );
}

export function isRestoration(value: unknown): value is WorkspaceRestoration {
  return (
    isRecord(value) &&
    isRevision(value.generation) &&
    isNullableString(value.activeTabId) &&
    Array.isArray(value.tabs) &&
    value.tabs.every(isRestoredTab) &&
    Array.isArray(value.folders) &&
    value.folders.every(isRestoredFolder) &&
    isRecord(value.sidebars) &&
    typeof value.sidebars.fileTree === 'boolean' &&
    typeof value.sidebars.outline === 'boolean' &&
    Array.isArray(value.issues) &&
    value.issues.every(isDesktopErrorCode)
  );
}

export function isSaveReceipt(
  value: unknown,
  revision: number,
): value is { version: string; editRevision: number } {
  return isRecord(value) && typeof value.version === 'string' && value.editRevision === revision;
}

export function isCheckpointReceipt(value: unknown, sequence: number): value is CheckpointReceipt {
  return (
    isRecord(value) &&
    isRevision(value.sequence) &&
    value.sequence === sequence &&
    Array.isArray(value.draftFailures) &&
    value.draftFailures.every(
      (failure) =>
        isRecord(failure) && typeof failure.tabId === 'string' && isDesktopErrorCode(failure.code),
    )
  );
}

export function isSaveAsReceipt(value: unknown, revision: number): value is SaveAsReceipt {
  return isRecord(value) && isFile(value.file) && value.editRevision === revision;
}
