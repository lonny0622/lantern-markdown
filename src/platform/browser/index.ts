import sample from './sample.md?raw';

import {
  DEFAULT_LOCALE,
  isLocale,
  type DesktopHost,
  type FileSnapshot,
  type Theme,
  type WorkspaceCheckpoint,
} from '../contract';

const LOCALE_PREFERENCE_KEY = 'lantern-markdown.locale';

const samples: FileSnapshot[] = [
  { fileId: 'sample', displayPath: '/示例/编辑样例.md', markdown: sample, version: '0' },
  {
    fileId: 'nested',
    displayPath: '/示例/参考/编辑样例.md',
    markdown: '# 参考文档\n\n第二个标签。\n',
    version: '0',
  },
];

export function createBrowserHost(): DesktopHost {
  let theme: Theme = 'system';
  let version = 0;
  let generation = 0;
  let saved: WorkspaceCheckpoint | undefined;
  const files = new Map(samples.map((file) => [file.fileId, file]));
  const recents = new Set<string>();
  const folder = { folderId: 'samples', name: '示例', displayPath: '/示例' };
  function getFile(fileId: string) {
    const file = files.get(fileId);
    if (!file) throw { code: 'notFound' };
    return file;
  }
  function openFile(fileId: string) {
    const file = getFile(fileId);
    recents.delete(fileId);
    recents.add(fileId);
    return file;
  }
  return {
    copyText: (text) => navigator.clipboard.writeText(text),
    translation: null,
    locale: {
      async getLocale() {
        const stored = localStorage.getItem(LOCALE_PREFERENCE_KEY);
        return isLocale(stored) ? stored : DEFAULT_LOCALE;
      },
      async setLocale(locale) {
        localStorage.setItem(LOCALE_PREFERENCE_KEY, locale);
      },
      async onLocaleChange(listener) {
        function synchronize(event: StorageEvent) {
          if (event.key !== LOCALE_PREFERENCE_KEY) return;
          listener(isLocale(event.newValue) ? event.newValue : DEFAULT_LOCALE);
        }
        window.addEventListener('storage', synchronize);
        return () => window.removeEventListener('storage', synchronize);
      },
    },
    appearance: {
      async getTheme() {
        return theme;
      },
      async setTheme(next) {
        theme = next;
      },
    },
    documents: {
      async chooseFiles() {
        return { files: samples.map((file) => openFile(file.fileId)), failures: [] };
      },
      async takeOpenRequests() {
        return { files: [], failures: [] };
      },
      async onOpenRequests() {
        return () => {};
      },
      async chooseFolders() {
        return { folders: [folder], failures: [] };
      },
      async listFolder(_folderId, path) {
        return path.length
          ? [
              {
                name: '编辑样例.md',
                displayPath: '/示例/参考/编辑样例.md',
                path: ['参考', '编辑样例.md'],
                directory: false,
              },
            ]
          : [
              { name: '参考', displayPath: '/示例/参考', path: ['参考'], directory: true },
              {
                name: '编辑样例.md',
                displayPath: '/示例/编辑样例.md',
                path: ['编辑样例.md'],
                directory: false,
              },
            ];
      },
      async openFolderFile(_folderId, path) {
        return openFile(path.length > 1 ? 'nested' : 'sample');
      },
      async searchFolders(folderIds, query) {
        const terms = query.toLocaleLowerCase().replaceAll('\\', '/').trim().split(/\s+/);
        const hits = folderIds.includes(folder.folderId)
          ? samples.flatMap(({ displayPath }) => {
              const relative = displayPath.slice(folder.displayPath.length + 1);
              if (!terms.every((term) => relative.toLocaleLowerCase().includes(term))) return [];
              const path = relative.split('/');
              return [
                {
                  folderId: folder.folderId,
                  entry: { name: path.at(-1) ?? relative, displayPath, path, directory: false },
                },
              ];
            })
          : [];
        return { hits, truncated: false, skipped: 0 };
      },
      async listRecentFiles() {
        return [...recents]
          .reverse()
          .slice(0, 20)
          .map((id) => {
            const { displayPath } = getFile(id);
            return { id, name: displayPath.split('/').at(-1) ?? displayPath, displayPath };
          });
      },
      async openRecentFile(id) {
        if (!recents.has(id)) throw { code: 'notFound' };
        return openFile(id);
      },
      async readFile(fileId) {
        return getFile(fileId);
      },
      async openDocumentLink(fileId, relative) {
        const source = getFile(fileId);
        const target = new URL(relative, new URL(source.displayPath, 'file:///'));
        const path = decodeURIComponent(target.pathname);
        const file = [...files.values()].find((item) => item.displayPath === path);
        if (!file) throw { code: 'notFound' };
        return openFile(file.fileId);
      },
      async openWebLink(url) {
        window.open(url, '_blank', 'noopener,noreferrer');
      },
      async saveFile(input) {
        const file = getFile(input.fileId);
        if (input.expectedVersion !== file.version) throw { code: 'fileConflict' };
        const next = { ...file, markdown: input.markdown, version: String(++version) };
        files.set(file.fileId, next);
        return { version: next.version, editRevision: input.editRevision };
      },
      async saveAs(input) {
        const id = String(++version);
        const file = {
          fileId: id,
          displayPath: `/示例/${input.suggestedName}`,
          markdown: input.markdown,
          version: id,
        };
        files.set(id, file);
        openFile(id);
        return { kind: 'saved', receipt: { file, editRevision: input.editRevision } };
      },
      async replaceFile() {
        throw { code: 'notAuthorized' };
      },
      async restoreWorkspace() {
        return {
          generation: ++generation,
          activeTabId: saved?.activeTabId ?? null,
          tabs: (saved?.tabs ?? []).map((tab) => ({
            ...tab,
            file: tab.fileId ? getFile(tab.fileId) : null,
            issue: null,
          })),
          folders: (saved?.folders ?? []).map(({ expanded, expandedDirectories }) => ({
            root: folder,
            expanded,
            expandedDirectories,
            issue: null,
          })),
          sidebars: saved?.sidebars ?? { fileTree: false, outline: false },
          issues: [],
        };
      },
      async checkpointWorkspace(input) {
        const previous = new Map(saved?.tabs.map((tab) => [tab.tabId, tab.draft]));
        saved = {
          ...input,
          tabs: input.tabs.map(({ retainDraft, ...tab }) => ({
            ...tab,
            draft: retainDraft ? (previous.get(tab.tabId) ?? null) : tab.draft,
          })),
        };
        return { sequence: input.sequence, draftFailures: [] };
      },
      async onCloseRequested() {
        return () => {};
      },
      async finishClose() {},
    },
    async onMenuCommand() {
      return () => {};
    },
    async showWorkspace() {},
  };
}
