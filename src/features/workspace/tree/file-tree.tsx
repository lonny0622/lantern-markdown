import { useTranslation } from 'react-i18next';
import type { FolderEntry, RestoredFolder } from '../../../platform/contract';
import { NavigationScroll, stickyAncestor } from '../../../ui/navigation';
import { Button, Icon, IconButton } from '../../../ui/primitives';
import { branchKey, type useFileTree } from './use-file-tree';

import './tree.css';

interface FileTreeProps {
  tree: ReturnType<typeof useFileTree>;
  activePath: string | null;
  disabled: boolean;
  choose(): void;
  open(folderId: string, entry: FolderEntry): void;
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
  const { t } = useTranslation();
  function renderBranch(folder: RestoredFolder, expanded: ReadonlySet<string>, path: string[]) {
    const folderId = folder.root.folderId;
    const items = tree.branches.get(folderId)?.get(branchKey(path));
    if (!items || items === 'loading')
      return (
        <p className="file-tree__hint" role="status">
          {t('workspace.loadingFolder')}
        </p>
      );
    if (items === 'failed')
      return (
        <Button onClick={() => void tree.load(folderId, path)}>{t('workspace.retryFolder')}</Button>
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
                name={entry.name}
                displayPath={entry.displayPath}
                disabled={disabled}
                expanded={entry.directory ? opened : undefined}
                active={entry.displayPath === activePath}
                stickyDepth={path.length + 1}
                onClick={() =>
                  entry.directory ? tree.toggle(folder, entry.path) : open(folderId, entry)
                }
              />
              {opened && renderBranch(folder, expanded, entry.path)}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="file-tree">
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
            <Button disabled={disabled} onClick={() => tree.restore(tree.folders)}>
              {t('workspace.refresh')}
            </Button>
          </>
        )}
      </div>
      <NavigationScroll>
        {tree.folders.length ? (
          <ul className="file-tree__branch file-tree__roots">
            {tree.folders.map((folder) => (
              <li key={folder.root.folderId}>
                <div className="file-tree__root-row" {...stickyAncestor(0, folder.expanded)}>
                  <TreeEntry
                    name={folder.root.name}
                    displayPath={folder.root.displayPath}
                    disabled={disabled}
                    expanded={folder.expanded}
                    onClick={() => tree.toggle(folder, [])}
                  />
                  <IconButton
                    className="file-tree__remove"
                    icon="close"
                    label={t('workspace.removeRoot', { folder: folder.root.name })}
                    disabled={disabled}
                    onClick={() => tree.remove(folder.root.folderId)}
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
    </div>
  );
}
