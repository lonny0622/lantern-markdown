import type { DocumentFiles, FileSnapshot, SaveFileResult } from '../contract';
import { invokeDesktop, invalidResponse } from './invoke';

function isFileSnapshot(value: unknown): value is FileSnapshot {
  return (
    typeof value === 'object' &&
    value !== null &&
    'fileId' in value &&
    typeof value.fileId === 'string' &&
    'displayPath' in value &&
    typeof value.displayPath === 'string' &&
    'markdown' in value &&
    typeof value.markdown === 'string' &&
    'version' in value &&
    typeof value.version === 'string' &&
    'recoveryConflict' in value &&
    typeof value.recoveryConflict === 'boolean' &&
    'recoveryUnverified' in value &&
    typeof value.recoveryUnverified === 'boolean'
  );
}

function isSaveFileResult(value: unknown): value is SaveFileResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    typeof value.version === 'string' &&
    'editRevision' in value &&
    typeof value.editRevision === 'number' &&
    Number.isSafeInteger(value.editRevision)
  );
}

async function readSnapshot(
  command: 'pick_document' | 'recover_draft',
  args?: Record<string, unknown>,
) {
  const file = await invokeDesktop(command, args);
  if (file !== null && !isFileSnapshot(file)) throw invalidResponse();
  return file;
}

export const documentFiles: DocumentFiles = {
  async pickDocument(discard) {
    return readSnapshot('pick_document', { discard: discard ?? null });
  },
  async recoverDraft() {
    return readSnapshot('recover_draft');
  },
  async checkpointDraft(input) {
    await invokeDesktop('checkpoint_draft', { input });
  },
  async saveFile(input) {
    const result = await invokeDesktop('save_file', { input });
    if (!isSaveFileResult(result) || result.editRevision !== input.editRevision) {
      throw invalidResponse();
    }
    return result;
  },
};
