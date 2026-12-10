import { useTranslation } from 'react-i18next';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import {
  toDesktopError,
  type DocumentFiles,
  type FolderRoot,
  type FolderSearchHit,
  type FolderSearchResult,
} from '../../../platform/contract';
import { Button, Icon, TextInput, useModalDialog } from '../../../ui/primitives';

import './search.css';

const SEARCH_DELAY_MS = 180;
const MAX_QUERY_LENGTH = 160;

interface FolderSearchDialogProps {
  folders: readonly FolderRoot[];
  files: Pick<DocumentFiles, 'searchFolders'>;
  disabled: boolean;
  onChooseFolder(): Promise<void>;
  onOpen(hit: FolderSearchHit): Promise<boolean>;
  onClose(): void;
}

type Outcome = { key: string; result: FolderSearchResult } | { key: string; error: true };

export function FolderSearchDialog({
  folders,
  files,
  disabled,
  onChooseFolder,
  onOpen,
  onClose,
}: FolderSearchDialogProps) {
  const { t } = useTranslation();
  const modal = useModalDialog(true);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failedOpening, setFailedOpening] = useState(false);
  const query = text.trim();
  const folderIds = useMemo(() => folders.map(({ folderId }) => folderId), [folders]);
  const key = JSON.stringify([query, folderIds]);
  const current = key === outcome?.key ? outcome : null;
  const result = current && 'result' in current ? current.result : null;
  const hits = result?.hits ?? [];

  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!query || !folderIds.length) return;
    let active = true;
    const timer = setTimeout(() => {
      void files.searchFolders(folderIds, query).then(
        (result) => {
          if (active) setOutcome({ key, result });
        },
        (error: unknown) => {
          if (active && toDesktopError(error).code !== 'cancelled') {
            setOutcome({ key, error: true });
          }
        },
      );
    }, SEARCH_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [files, folderIds, key, query]);

  function navigate(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || !hits.length) return;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = Array.from(results.current?.querySelectorAll('button:enabled') ?? []);
    const index = buttons.findIndex((button) => button === event.target);
    const next = event.key === 'ArrowDown' ? buttons[index + 1] : buttons[index - 1];
    event.preventDefault();
    if (next instanceof HTMLButtonElement) next.focus();
    else input.current?.focus();
  }

  async function open(hit: FolderSearchHit) {
    if (disabled) return;
    setFailedOpening(false);
    if (await onOpen(hit)) closeButton.current?.click();
    else setFailedOpening(true);
  }

  const status = !folders.length
    ? t('workspace.searchNeedsFolder')
    : !query
      ? t('workspace.searchHint')
      : !current
        ? t('workspace.searching')
        : 'error' in current
          ? t('workspace.searchFailed')
          : hits.length
            ? t('workspace.searchMatches', { total: hits.length })
            : t('workspace.searchEmpty');

  return (
    <dialog
      {...modal}
      className="workspace-dialog folder-search"
      aria-labelledby="folder-search-title"
      onClose={onClose}
      onKeyDown={navigate}
    >
      <div className="folder-search__header">
        <h2 id="folder-search-title">{t('workspace.search')}</h2>
        <form method="dialog">
          <Button ref={closeButton} type="submit" aria-label={t('workspace.closeSearch')}>
            <Icon name="close" />
          </Button>
        </form>
      </div>
      <form
        className="folder-search__field"
        onSubmit={(event) => {
          event.preventDefault();
          if (hits[0]) void open(hits[0]);
        }}
      >
        <Icon name="search" />
        <TextInput
          ref={input}
          autoFocus
          type="search"
          aria-label={t('workspace.searchField')}
          aria-controls="folder-search-results"
          placeholder={t('workspace.searchPlaceholder')}
          value={text}
          maxLength={MAX_QUERY_LENGTH}
          onChange={(event) => {
            const next = event.currentTarget.value;
            setText(next);
            if (next.trim() !== query) setOutcome(null);
            setFailedOpening(false);
          }}
        />
      </form>
      {!folders.length && (
        <Button variant="outline" disabled={disabled} onClick={() => void onChooseFolder()}>
          {t('common.openFolderDialog')}
        </Button>
      )}
      <p className="folder-search__status" role="status">
        {status}
        {result?.truncated && t('workspace.searchTruncated')}
        {!!result?.skipped && <> {t('workspace.searchSkipped')}</>}
      </p>
      {failedOpening && <p role="alert">{t('workspace.searchOpenFailed')}</p>}
      <ul id="folder-search-results" className="folder-search__results" ref={results}>
        {hits.map((hit) => {
          const folderName = folders.find((folder) => folder.folderId === hit.folderId)?.name;
          const container = [folderName, ...hit.entry.path.slice(0, -1)]
            .filter(Boolean)
            .join(' / ');
          return (
            <li key={hit.entry.displayPath}>
              <Button
                disabled={disabled}
                title={hit.entry.displayPath}
                onClick={() => void open(hit)}
              >
                <Icon name="file" />
                <span>
                  <strong>{hit.entry.name}</strong>
                  <small>{container}</small>
                </span>
              </Button>
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}
