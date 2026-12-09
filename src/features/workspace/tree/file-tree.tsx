import type { FolderEntry } from '../../../platform/contract';
import { NavigationScroll, stickyAncestor } from '../../../ui/navigation';
import { Button, Icon, IconButton } from '../../../ui/primitives';
import { branchKey, type useFileTree } from './use-file-tree';

import './tree.css';

interface FileTreeProps {
  tree: ReturnType<typeof useFileTree>;
  activePath: string | null;
  disabled: boolean;
  choose(): void;
  open(entry: FolderEntry): void;
}

interface EntryProps {
  name: string;
  displayPath: string;
  expanded?: boolean;
  active?: boolean;
  disabled: boolean;
  stickyDepth?: number;
  onClick(): void;
}

function TreeEntry({
  name,
  displayPath,
  expanded,
  active,
  disabled,
  stickyDepth,
  onClick,
}: EntryProps) {
  const directory = expanded !== undefined;
  return (
    <Button
      className="file-tree__entry"
      disabled={disabled}
      title={displayPath}
      aria-expanded={expanded}
      aria-current={active ? 'page' : undefined}
      {...(stickyDepth === undefined ? {} : stickyAncestor(stickyDepth, expanded === true))}
      onClick={onClick}
    >
      <span className="file-tree__disclosure">
        {directory && <Icon name={expanded ? 'chevron-down' : 'chevron-right'} />}
      </span>
      <span className={directory ? 'file-tree__folder-icon' : 'file-tree__file-icon'}>
        <Icon name={directory ? (expanded ? 'folder-open' : 'folder') : 'file'} />
      </span>
      <span>{name}</span>
    </Button>
  );
}

export function FileTree({ tree, activePath, disabled, choose, open }: FileTreeProps) {
  const folder = tree.folder;
  const expanded = new Set(folder?.expandedDirectories.map(branchKey));

  function renderBranch(path: string[]) {
    if (!folder) return null;
    const folderId = folder.root.folderId;
    const items = tree.branches[branchKey(path)];
    if (!items || items === 'loading')
      return (
        <p className="file-tree__hint" role="status">
          正在读取目录…
        </p>
      );
    if (items === 'failed')
      return <Button onClick={() => void tree.load(folderId, path)}>重试读取目录</Button>;
    if (!items.length) return <p className="file-tree__hint">目录中没有 Markdown 文件或子目录</p>;

    return (
      <ul className="file-tree__branch">
        {items.map((entry) => {
          const key = branchKey(entry.path);
          const opened = entry.directory && expanded.has(key);
          return (
            <li key={key}>
              <TreeEntry
                name={entry.name}
                displayPath={entry.displayPath}
                disabled={disabled}
                expanded={entry.directory ? opened : undefined}
                active={entry.displayPath === activePath}
                stickyDepth={path.length}
                onClick={() => (entry.directory ? tree.toggle(entry.path) : open(entry))}
              />
              {opened && renderBranch(entry.path)}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="file-tree">
      <div className="file-tree__actions">
        {folder && <strong title={folder.root.displayPath}>{folder.root.name}</strong>}
        <IconButton icon="folder" label="打开文件夹" disabled={disabled} onClick={choose} />
        {folder && !folder.issue && (
          <>
            <IconButton
              icon="collapse"
              label="折叠所有目录"
              disabled={disabled || !folder.expandedDirectories.length}
              onClick={tree.collapseAll}
            />
            <Button disabled={disabled} onClick={() => tree.restore(folder)}>
              刷新
            </Button>
          </>
        )}
      </div>
      <NavigationScroll>
        {folder?.issue ? (
          <p className="file-tree__hint" role="status">
            文件夹不可访问，请重新选择。
          </p>
        ) : folder ? (
          renderBranch([])
        ) : (
          <p className="file-tree__hint">未打开文件夹</p>
        )}
      </NavigationScroll>
    </div>
  );
}
