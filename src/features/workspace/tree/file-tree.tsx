import type { FolderEntry } from '../../../platform/contract';
import { Button } from '../../../ui/primitives';
import { branchKey, type useFileTree } from './use-file-tree';

import './tree.css';

interface FileTreeProps {
  tree: ReturnType<typeof useFileTree>;
  activePath: string | null;
  disabled: boolean;
  choose(): void;
  open(entry: FolderEntry): void;
}

export function FileTree({ tree, activePath, disabled, choose, open }: FileTreeProps) {
  const folder = tree.folder;
  const expanded = new Set(folder?.expandedDirectories.map(branchKey));

  function renderBranch(path: string[]) {
    if (!folder) return null;
    const items = tree.branches[branchKey(path)];
    if (!items || items === 'loading') return <p role="status">正在读取目录…</p>;
    if (items === 'failed')
      return (
        <Button onClick={() => void tree.load(folder.root.folderId, path)}>重试读取目录</Button>
      );
    if (!items.length) return <p>目录中没有 Markdown 文件或子目录</p>;

    return (
      <ul className="file-tree__branch">
        {items.map((entry) => {
          const key = branchKey(entry.path);
          const opened = expanded.has(key);
          return (
            <li key={key}>
              <Button
                className="file-tree__entry"
                disabled={disabled}
                title={entry.displayPath}
                aria-expanded={entry.directory ? opened : undefined}
                aria-current={entry.displayPath === activePath ? 'page' : undefined}
                onClick={() => (entry.directory ? tree.toggle(entry.path) : open(entry))}
              >
                <span aria-hidden="true">{entry.directory ? (opened ? '▾' : '▸') : '·'}</span>
                <span>{entry.name}</span>
              </Button>
              {entry.directory && opened && renderBranch(entry.path)}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="file-tree">
      <div className="file-tree__actions">
        <Button disabled={disabled} onClick={choose}>
          打开文件夹
        </Button>
        {folder && !folder.issue && <Button onClick={() => tree.restore(folder)}>刷新</Button>}
      </div>
      {folder && <strong title={folder.root.displayPath}>{folder.root.name}</strong>}
      {folder?.issue ? (
        <p role="status">文件夹不可访问，请重新选择。</p>
      ) : folder ? (
        renderBranch([])
      ) : (
        <p>未打开文件夹</p>
      )}
    </div>
  );
}
