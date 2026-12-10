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
      <h2 id="recent-files-title">最近打开的文件</h2>
      {failed ? (
        <p role="status">无法读取最近文件。</p>
      ) : items?.length ? (
        <ul>
          {items.map((file) => (
            <li key={file.id}>
              <Button
                disabled={disabled}
                title={file.displayPath}
                aria-label={`打开 ${file.displayPath}`}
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
        <p role="status">{items ? '还没有最近打开的文件。' : '正在读取最近文件…'}</p>
      )}
    </section>
  );
}
