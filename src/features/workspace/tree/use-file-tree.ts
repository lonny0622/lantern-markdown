import { useCallback, useRef, useState } from 'react';

import type {
  DocumentFiles,
  FolderEntry,
  FolderRoot,
  RestoredFolder,
} from '../../../platform/contract';

type Branch = FolderEntry[] | 'loading' | 'failed';
type RootBranches = ReadonlyMap<string, Branch>;

function sameEntries(previous: Branch | undefined, next: Branch) {
  return (
    previous === next ||
    (Array.isArray(previous) &&
      Array.isArray(next) &&
      previous.length === next.length &&
      previous.every((entry, index) => {
        const updated = next[index]!;
        return (
          entry.displayPath === updated.displayPath &&
          entry.name === updated.name &&
          entry.directory === updated.directory &&
          branchKey(entry.path) === branchKey(updated.path)
        );
      }))
  );
}

export function branchKey(path: readonly string[]) {
  return path.join('/');
}

function visiblePaths(folder: RestoredFolder) {
  if (!folder.expanded || folder.issue) return [];
  const opened = new Set(folder.expandedDirectories.map(branchKey));
  return [
    [],
    ...folder.expandedDirectories.filter((path) =>
      path.every((_, depth) => depth === 0 || opened.has(branchKey(path.slice(0, depth)))),
    ),
  ];
}

export function useFileTree(files: DocumentFiles) {
  const [folders, setFolders] = useState<RestoredFolder[]>([]);
  const [branches, setBranches] = useState(new Map<string, RootBranches>());
  const [refreshing, setRefreshing] = useState(false);
  const requests = useRef(new Map<string, Map<string, symbol>>());
  const refreshRequest = useRef<symbol | null>(null);

  const load = useCallback(
    async (folderId: string, path: string[], keepRows = false) => {
      const key = branchKey(path);
      let pending = requests.current.get(folderId);
      if (!pending) {
        pending = new Map();
        requests.current.set(folderId, pending);
      }
      if (pending.has(key)) return;
      const request = Symbol();
      pending.set(key, request);

      function update(branch: Branch) {
        setBranches((current) => {
          const previous = current.get(folderId)?.get(key);
          if (
            (keepRows && branch === 'loading' && Array.isArray(previous)) ||
            sameEntries(previous, branch)
          )
            return current;
          const updated = new Map(current.get(folderId));
          updated.set(key, branch);
          return new Map(current).set(folderId, updated);
        });
      }

      update('loading');
      let branch: Branch;
      try {
        branch = await files.listFolder(folderId, path);
      } catch {
        branch = 'failed';
      }
      // 刷新和移除根目录会作废旧请求，即使随后又添加了同一个目录。
      if (requests.current.get(folderId)?.get(key) !== request) return;
      pending.delete(key);
      update(branch);
    },
    [files],
  );

  const loadVisible = useCallback(
    (folder: RestoredFolder, cached?: RootBranches) => {
      for (const path of visiblePaths(folder)) {
        if (!cached?.has(branchKey(path))) void load(folder.root.folderId, path);
      }
    },
    [load],
  );

  const restore = useCallback(
    (snapshot: RestoredFolder[]) => {
      refreshRequest.current = null;
      setRefreshing(false);
      requests.current.clear();
      setBranches(new Map());
      setFolders(snapshot);
      snapshot.forEach((folder) => loadVisible(folder));
    },
    [loadVisible],
  );

  async function refresh() {
    if (refreshRequest.current) return;
    const pathsByRoot = folders.map((folder) => ({
      id: folder.root.folderId,
      paths: visiblePaths(folder),
    }));
    const request = Symbol();
    refreshRequest.current = request;
    setRefreshing(true);
    requests.current.clear();
    setBranches((current) => {
      // 保留可见目录的滚动锚点，折叠分支在重新展开时读取。
      const retained = new Map<string, RootBranches>();
      for (const { id, paths } of pathsByRoot) {
        const byPath = current.get(id);
        if (!byPath) continue;
        const entries = new Map<string, Branch>();
        for (const path of paths) {
          const key = branchKey(path);
          const branch = byPath.get(key);
          if (branch) entries.set(key, branch);
        }
        retained.set(id, entries);
      }
      return retained;
    });
    await Promise.all(
      pathsByRoot.flatMap(({ id, paths }) => paths.map((path) => load(id, path, true))),
    );
    if (refreshRequest.current === request) {
      refreshRequest.current = null;
      setRefreshing(false);
    }
  }

  function replaceFolder(folder: RestoredFolder) {
    setFolders((current) =>
      current.map((entry) => (entry.root.folderId === folder.root.folderId ? folder : entry)),
    );
  }

  function add(roots: FolderRoot[]) {
    const next = new Map(folders.map((folder) => [folder.root.folderId, folder]));
    for (const root of roots) {
      const existing = next.get(root.folderId);
      const folder = {
        root,
        expanded: true,
        expandedDirectories: existing?.expandedDirectories ?? [],
        issue: null,
      };
      next.set(root.folderId, folder);
      loadVisible(folder, existing?.issue ? undefined : branches.get(root.folderId));
    }
    setFolders([...next.values()]);
  }

  function remove(folderId: string) {
    requests.current.delete(folderId);
    setFolders((current) => current.filter((folder) => folder.root.folderId !== folderId));
    setBranches((current) => {
      const updated = new Map(current);
      updated.delete(folderId);
      return updated;
    });
  }

  function toggle(folder: RestoredFolder, path: string[]) {
    const key = branchKey(path);
    const paths = folder.expandedDirectories;
    const opened = paths.some((entry) => branchKey(entry) === key);
    const next = path.length
      ? {
          ...folder,
          expandedDirectories: opened
            ? paths.filter((entry) => branchKey(entry) !== key)
            : [...paths, path],
        }
      : { ...folder, expanded: !folder.expanded };
    replaceFolder(next);
    loadVisible(next, branches.get(folder.root.folderId));
  }

  function collapseAll() {
    setFolders((current) =>
      current.map((folder) => ({ ...folder, expanded: false, expandedDirectories: [] })),
    );
  }

  return {
    folders,
    branches,
    restore,
    add,
    remove,
    toggle,
    load,
    collapseAll,
    refresh,
    refreshing,
  };
}
