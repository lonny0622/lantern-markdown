import { RecentFiles } from '../../features/documents';
import type { DocumentFiles } from '../../platform/contract';
import { Button, Icon, Notice } from '../../ui/primitives';

interface WelcomeProps {
  starting: boolean;
  disabled: boolean;
  openLabel: string;
  notice: string | null;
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
  return (
    <section className="empty-workspace" aria-labelledby="workspace-title">
      <span className="lantern-mark" aria-hidden="true" />
      <h1 id="workspace-title">灯下 Markdown</h1>
      {starting ? (
        <p role="status">正在恢复工作区…</p>
      ) : (
        <div className="empty-workspace__actions">
          <Button onClick={create} disabled={disabled}>
            <Icon name="file-add" />
            <span>新建文档</span>
            <kbd aria-hidden="true">⌘N</kbd>
          </Button>
          <Button onClick={open} disabled={disabled}>
            <Icon name="file" />
            <span>{openLabel}</span>
            <kbd aria-hidden="true">⌘O</kbd>
          </Button>
          <Button onClick={openFolder} disabled={disabled}>
            <Icon name="folder" />
            <span>打开文件夹</span>
            <kbd aria-hidden="true">⇧⌘O</kbd>
          </Button>
        </div>
      )}
      {notice && <Notice kind="error">{notice}</Notice>}
      {!starting && <RecentFiles files={files} disabled={disabled} onOpen={openRecent} />}
    </section>
  );
}
