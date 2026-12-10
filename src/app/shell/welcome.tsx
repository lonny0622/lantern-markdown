import { useTranslation } from 'react-i18next';
import appIcon from '../../../src-tauri/icons/icon.png';
import { renderMessage, type UiMessage } from '../../i18n';
import { RecentFiles } from '../../features/documents';
import type { DocumentFiles } from '../../platform/contract';
import { Button, Icon, Notice } from '../../ui/primitives';

interface WelcomeProps {
  starting: boolean;
  disabled: boolean;
  openLabel: string;
  notice: UiMessage | null;
  files: Pick<DocumentFiles, 'listRecentFiles'>;
  create(): void;
  open(): void;
  openFolder(): void;
  openRecent(id: string): Promise<boolean>;
}

export function Welcome({
  starting,
  disabled,
  openLabel,
  notice,
  files,
  create,
  open,
  openFolder,
  openRecent,
}: WelcomeProps) {
  const { t } = useTranslation();
  return (
    <section className="empty-workspace" aria-labelledby="workspace-title">
      <img className="lantern-mark" src={appIcon} alt="" />
      <h1 id="workspace-title">{t('common.appName')}</h1>
      {starting ? (
        <p role="status">{t('workspace.restoring')}</p>
      ) : (
        <div className="empty-workspace__actions">
          <Button onClick={create} disabled={disabled}>
            <Icon name="file-add" />
            <span>{t('common.newDocument')}</span>
            <kbd aria-hidden="true">⌘N</kbd>
          </Button>
          <Button onClick={open} disabled={disabled}>
            <Icon name="file" />
            <span>{openLabel}</span>
            <kbd aria-hidden="true">⌘O</kbd>
          </Button>
          <Button onClick={openFolder} disabled={disabled}>
            <Icon name="folder" />
            <span>{t('common.openFolder')}</span>
            <kbd aria-hidden="true">⇧⌘O</kbd>
          </Button>
        </div>
      )}
      {notice && <Notice kind="error">{renderMessage(t, notice)}</Notice>}
      {!starting && <RecentFiles files={files} disabled={disabled} onOpen={openRecent} />}
    </section>
  );
}
