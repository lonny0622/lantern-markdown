import sample from './sample.md?raw';

import type { DesktopHost, FileSnapshot, Theme } from '../contract';

export function createBrowserHost(): DesktopHost {
  // 浏览器预览仅使用合成文档及内存文件。
  let theme: Theme = 'system';
  let version = 0;
  let nextFileId = 0;
  let file: FileSnapshot = {
    fileId: 'browser-sample',
    displayPath: '编辑样例.md',
    markdown: sample,
    version: String(version),
    recoveryConflict: false,
    recoveryUnverified: false,
  };
  return {
    appearance: {
      async getTheme() {
        return theme;
      },
      async setTheme(next) {
        theme = next;
      },
    },
    documents: {
      async pickDocument() {
        file = { ...file, fileId: `browser-sample-${++nextFileId}` };
        return file;
      },
      async recoverDraft() {
        return null;
      },
      async checkpointDraft() {},
      async saveFile(input) {
        if (input.fileId !== file.fileId || input.expectedVersion !== file.version) {
          throw { code: 'fileConflict' };
        }
        file = { ...file, markdown: input.markdown, version: String(++version) };
        return { version: file.version, editRevision: input.editRevision };
      },
    },
    async showWorkspace() {},
  };
}
