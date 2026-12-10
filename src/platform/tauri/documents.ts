import { listen } from '@tauri-apps/api/event';

import type { DocumentFiles, FolderSearchResult, RecentFile } from '../contract';
import { invokeDesktop, invalidResponse } from './invoke';
import {
  isFile,
  isFolderEntry,
  isOpenBatch,
  isOpenedFolders,
  isRestoration,
  isCheckpointReceipt,
  isSaveReceipt,
  isSaveAsReceipt,
  isRevision,
} from './workspace-response';

async function readBatch(command: 'choose_files' | 'take_open_requests') {
  const result = await invokeDesktop(command);
  if (!isOpenBatch(result)) throw invalidResponse();
  return result;
}

async function readFile(
  command: 'read_file' | 'open_folder_file' | 'open_document_link' | 'open_recent_file',
  args: Record<string, unknown>,
) {
  const result = await invokeDesktop(command, args);
  if (!isFile(result)) throw invalidResponse();
  return result;
}

function isSearchResult(value: unknown): value is FolderSearchResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'hits' in value &&
    Array.isArray(value.hits) &&
    value.hits.every(
      (hit: unknown) =>
        typeof hit === 'object' &&
        hit !== null &&
        'folderId' in hit &&
        typeof hit.folderId === 'string' &&
        'entry' in hit &&
        isFolderEntry(hit.entry) &&
        !hit.entry.directory,
    ) &&
    'truncated' in value &&
    typeof value.truncated === 'boolean' &&
    'skipped' in value &&
    typeof value.skipped === 'number' &&
    Number.isSafeInteger(value.skipped) &&
    value.skipped >= 0
  );
}

function isRecentFile(value: unknown): value is RecentFile {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'name' in value &&
    typeof value.name === 'string' &&
    'displayPath' in value &&
    typeof value.displayPath === 'string'
  );
}

export const documentFiles: DocumentFiles = {
  chooseFiles: () => readBatch('choose_files'),
  takeOpenRequests: () => readBatch('take_open_requests'),
  onOpenRequests: (listener) => listen('open-requests-available', listener),
  async chooseFolders() {
    const result = await invokeDesktop('choose_folders');
    if (!isOpenedFolders(result)) throw invalidResponse();
    return result;
  },
  async listFolder(folderId, path) {
    const result = await invokeDesktop('list_folder', { input: { folderId, path } });
    if (!Array.isArray(result) || !result.every(isFolderEntry)) throw invalidResponse();
    return result;
  },
  async searchFolders(folderIds, query) {
    const result = await invokeDesktop('search_folders', { folderIds, query });
    if (!isSearchResult(result)) throw invalidResponse();
    return result;
  },
  async listRecentFiles() {
    const result = await invokeDesktop('recent_files');
    if (!Array.isArray(result) || !result.every(isRecentFile)) throw invalidResponse();
    return result;
  },
  openRecentFile: (id) => readFile('open_recent_file', { id }),
  openFolderFile: (folderId, path) => readFile('open_folder_file', { input: { folderId, path } }),
  readFile: (fileId) => readFile('read_file', { fileId }),
  openDocumentLink: (fileId, relative, folderIds) =>
    readFile('open_document_link', { fileId, relative, folderIds }),
  async openWebLink(url) {
    await invokeDesktop('open_web_link', { url });
  },
  async saveFile(input) {
    const result = await invokeDesktop('save_file', { input });
    if (!isSaveReceipt(result, input.editRevision)) throw invalidResponse();
    return result;
  },
  async saveAs(input) {
    const result = await invokeDesktop('save_as', { input });
    if (result === null) return null;
    if (!result || typeof result !== 'object' || !('kind' in result)) throw invalidResponse();
    if (
      result.kind === 'saved' &&
      'receipt' in result &&
      isSaveAsReceipt(result.receipt, input.editRevision)
    ) {
      return { kind: 'saved', receipt: result.receipt };
    }
    if (
      result.kind === 'replace' &&
      'token' in result &&
      isRevision(result.token) &&
      'target' in result &&
      isFile(result.target)
    ) {
      return { kind: 'replace', token: result.token, target: result.target };
    }
    throw invalidResponse();
  },
  async replaceFile(input) {
    const result = await invokeDesktop('replace_file', { input });
    if (!isSaveAsReceipt(result, input.editRevision)) throw invalidResponse();
    return result;
  },
  async restoreWorkspace() {
    const result = await invokeDesktop('restore_workspace');
    if (!isRestoration(result)) throw invalidResponse();
    return result;
  },
  async checkpointWorkspace(input) {
    const result = await invokeDesktop('checkpoint_workspace', { input });
    if (!isCheckpointReceipt(result, input.sequence)) throw invalidResponse();
    return result;
  },
  async onCloseRequested(listener) {
    const unlisten = await listen('workspace-close-requested', listener);
    try {
      await invokeDesktop('arm_close');
      return unlisten;
    } catch (error) {
      unlisten();
      throw error;
    }
  },
  async finishClose() {
    await invokeDesktop('finish_close');
  },
};
