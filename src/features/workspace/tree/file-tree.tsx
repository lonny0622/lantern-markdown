import { memo, useLayoutEffect, useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderEntry, RestoredFolder } from '../../../platform/contract';
import { NavigationScroll, stickyAncestor } from '../../../ui/navigation';
import { Button, Icon, IconButton } from '../../../ui/primitives';
import { branchKey, type useFileTree } from './use-file-tree';

import './tree.css';

type Tree = ReturnType<typeof useFileTree>;

interface FileTreeProps {
  tree: Tree;
  activePath: string | null;
  disabled: boolean;
  choose(): void;
  open(folderId: string, entry: FolderEntry): void;
}

type TreeCommands = RefObject<Pick<FileTreeProps, 'tree' | 'open' | 'disabled'>>;

interface EntryProps {
  folder: RestoredFolder;
  entry?: FolderEntry;
  expanded?: boolean;
  active?: boolean;
  stickyDepth?: number;
  commands: TreeCommands;
}

const TreeEntry = memo(function TreeEntry({
  folder,
  entry,
  expanded,
  active,
  stickyDepth,
  commands,
}: EntryProps) {
  const directory = expanded !== undefined;
  const item = entry ?? folder.root;
  return (
    <Button
      className="file-tree__entry"
      title={item.displayPath}
      aria-expanded={expanded}
      aria-current={active ? 'page' : undefined}
      {...(stickyDepth === undefined ? {} : stickyAncestor(stickyDepth, expanded === true))}
      onClick={() => {
        const { tree, open, disabled } = commands.current;
        if (disabled) return;
        if (!entry || entry.directory) tree.toggle(folder, entry?.path ?? []);
        else open(folder.root.folderId, entry);
      }}
    >
      <span className="file-tree__disclosure">
        {directory && <Icon name={expanded ? 'chevron-down' : 'chevron-right'} />}
      </span>
      <span className={directory ? 'file-tree__folder-icon' : 'file-tree__file-icon'}>
        <Icon name={directory ? (expanded ? 'folder-open' : 'folder') : 'file'} />
      </span>
      <span>{item.name}</span>
    </Button>
  );
});

interface FileTreeRowsProps extends Pick<Tree, 'folders' | 'branches'> {
  activePath: string | null;
  commands: TreeCommands;
}

const FileTreeRows = memo(function FileTreeRows({
  folders,
  branches,
  activePath,
  commands,
}: FileTreeRowsProps) {
  const { t } = useTranslation();
  function renderBranch(folder: RestoredFolder, expanded: ReadonlySet<string>, path: string[]) {
    const folderId = folder.root.folderId;
    const items = branches.get(folderId)?.get(branchKey(path));
    if (!items || items === 'loading')
      return (
        <p className="file-tree__hint" role="status">
          {t('workspace.loadingFolder')}
        </p>
      );
    if (items === 'failed')
      return (
        <Button
          onClick={() => {
            const { tree, disabled } = commands.current;
            if (!disabled) void tree.load(folderId, path);
          }}
        >
          {t('workspace.retryFolder')}
        </Button>
      );
    if (!items.length) return <p className="file-tree__hint">{t('workspace.folderEmpty')}</p>;

    return (
      <ul className="file-tree__branch">
        {items.map((entry) => {
          const key = branchKey(entry.path);
          const opened = entry.directory && expanded.has(key);
          return (
            <li key={key}>
              <TreeEntry
                folder={folder}
                entry={entry}
                commands={commands}
                expanded={entry.directory ? opened : undefined}
                active={entry.displayPath === activePath}
                stickyDepth={path.length + 1}
              />
              {opened && renderBranch(folder, expanded, entry.path)}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <NavigationScroll>
      {folders.length ? (
        <ul className="file-tree__branch file-tree__roots">
          {folders.map((folder) => (
            <li key={folder.root.folderId}>
              <div className="file-tree__root-row" {...stickyAncestor(0, folder.expanded)}>
                <TreeEntry folder={folder} commands={commands} expanded={folder.expanded} />
                <IconButton
                  className="file-tree__remove"
                  icon="close"
                  label={t('workspace.removeRoot', { folder: folder.root.name })}
                  onClick={() => {
                    const { tree, disabled } = commands.current;
                    if (!disabled) tree.remove(folder.root.folderId);
                  }}
                />
              </div>
              {folder.expanded &&
                (folder.issue ? (
                  <p className="file-tree__hint" role="status">
                    {t('workspace.folderUnavailable')}
                  </p>
                ) : (
                  renderBranch(folder, new Set(folder.expandedDirectories.map(branchKey)), [])
                ))}
            </li>
          ))}
        </ul>
      ) : (
        <p className="file-tree__hint">{t('workspace.noFolders')}</p>
      )}
    </NavigationScroll>
  );
});

export function FileTree({ tree, activePath, disabled, choose, open }: FileTreeProps) {
  const { t } = useTranslation();
  const commands = useRef({ tree, open, disabled });

  useLayoutEffect(() => {
    // 目录行读取最新命令，编辑修订号和在途的文档状态无需驱动整棵树渲染。
    commands.current = { tree, open, disabled };
  }, [tree, open, disabled]);

  return (
    <div className="file-tree" aria-disabled={disabled || undefined}>
      <div className="file-tree__actions">
        <IconButton
          icon="folder"
          label={t('common.openFolder')}
          disabled={disabled}
          onClick={choose}
        />
        {tree.folders.length > 0 && (
          <>
            <IconButton
              icon="collapse"
              label={t('workspace.collapseFolders')}
              disabled={disabled || !tree.folders.some((folder) => folder.expanded)}
              onClick={tree.collapseAll}
            />
            <Button
              aria-busy={tree.refreshing || undefined}
              aria-disabled={tree.refreshing || undefined}
              disabled={disabled}
              onClick={() => {
                if (!tree.refreshing) void tree.refresh();
              }}
            >
              {t(tree.refreshing ? 'workspace.refreshing' : 'workspace.refresh')}
            </Button>
          </>
        )}
      </div>
      <FileTreeRows
        folders={tree.folders}
        branches={tree.branches}
        activePath={activePath}
        commands={commands}
      />
    </div>
  );
}
