import { useCallback, useRef, useState } from 'react';

import type { DocumentFiles, FolderEntry, RestoredFolder } from '../../../platform/contract';

type Branch = FolderEntry[] | 'loading' | 'failed';

export function branchKey(path: string[]) {
  return path.join('/');
}

export function useFileTree(files: DocumentFiles) {
  const [folder, setFolder] = useState<RestoredFolder | null>(null);
  const [branches, setBranches] = useState<Record<string, Branch>>({});
  const tree = useRef(0);

  const load = useCallback(
    async (folderId: string, path: string[]) => {
      const requestTree = tree.current;
      const key = branchKey(path);
      setBranches((current) => ({ ...current, [key]: 'loading' }));
      let branch: Branch;
      try {
        branch = await files.listFolder(folderId, path);
      } catch {
        branch = 'failed';
      }
      if (tree.current === requestTree) setBranches((current) => ({ ...current, [key]: branch }));
    },
    [files],
  );

  const restore = useCallback(
    (snapshot: RestoredFolder | null) => {
      tree.current += 1;
      setBranches({});
      setFolder(snapshot);
      if (!snapshot || snapshot.issue) return;
      void load(snapshot.root.folderId, []);
      const expandedKeys = new Set(snapshot.expandedDirectories.map(branchKey));
      for (const path of snapshot.expandedDirectories) {
        // 隐藏分支由父目录展开时再加载。
        if (
          path.every((_, depth) => depth === 0 || expandedKeys.has(branchKey(path.slice(0, depth))))
        ) {
          void load(snapshot.root.folderId, path);
        }
      }
    },
    [load],
  );

  function toggle(path: string[]) {
    if (!folder) return;
    const key = branchKey(path);
    const paths = folder.expandedDirectories;
    const opened = paths.some((entry) => branchKey(entry) === key);
    setFolder({
      ...folder,
      expandedDirectories: opened
        ? paths.filter((entry) => branchKey(entry) !== key)
        : [...paths, path],
    });
    if (opened) return;
    const openedKeys = new Set([...paths.map(branchKey), key]);
    for (const child of [
      path,
      ...paths.filter((entry) => branchKey(entry).startsWith(key + '/')),
    ]) {
      const childKey = branchKey(child);
      if (
        branches[childKey] === undefined &&
        child.every((_, depth) => depth === 0 || openedKeys.has(branchKey(child.slice(0, depth))))
      ) {
        void load(folder.root.folderId, child);
      }
    }
  }

  function collapseAll() {
    setFolder((previous) => previous && { ...previous, expandedDirectories: [] });
  }

  return { folder, branches, restore, toggle, load, collapseAll };
}
