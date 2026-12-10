import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';

import type { DocumentFiles, RecentFile } from '../../../platform/contract';
import { Button, Icon } from '../../../ui/primitives';

import './recent.css';

interface RecentFilesProps {
  files: Pick<DocumentFiles, 'listRecentFiles'>;
  disabled: boolean;
  onOpen(id: string): Promise<boolean>;
}

export function RecentFiles({ files, disabled, onOpen }: RecentFilesProps) {
  const { t } = useTranslation();
  const [items, setItems] = useState<RecentFile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    void files.listRecentFiles().then(
      (recent) => {
        if (active) {
          setItems(recent);
          setFailed(false);
        }
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [files, refresh]);

  async function open(id: string) {
    if (!(await onOpen(id))) setRefresh((version) => version + 1);
  }

  return (
    <section className="recent-files" aria-labelledby="recent-files-title">
      <h2 id="recent-files-title">{t('documents.recent')}</h2>
      {failed ? (
        <p role="status">{t('documents.recentFailed')}</p>
      ) : items?.length ? (
        <ul>
          {items.map((file) => (
            <li key={file.id}>
              <Button
                disabled={disabled}
                title={file.displayPath}
                aria-label={t('common.openPath', { path: file.displayPath })}
                onClick={() => void open(file.id)}
              >
                <Icon name="file" />
                <span>
                  <strong>{file.name}</strong>
                  <small>{file.displayPath}</small>
                </span>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">{items ? t('documents.recentEmpty') : t('documents.recentLoading')}</p>
      )}
    </section>
  );
}
