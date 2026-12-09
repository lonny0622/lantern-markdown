import { useCallback, useRef, useState } from 'react';

import type {
  DocumentFiles,
  FolderEntry,
  FolderRoot,
  RestoredFolder,
} from '../../../platform/contract';

type Branch = FolderEntry[] | 'loading' | 'failed';
type RootBranches = ReadonlyMap<string, Branch>;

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
  const requests = useRef(new Map<string, Map<string, symbol>>());

  const load = useCallback(
    async (folderId: string, path: string[]) => {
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
      requests.current.clear();
      setBranches(new Map());
      setFolders(snapshot);
      snapshot.forEach((folder) => loadVisible(folder));
    },
    [loadVisible],
  );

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

  return { folders, branches, restore, add, remove, toggle, load, collapseAll };
}
