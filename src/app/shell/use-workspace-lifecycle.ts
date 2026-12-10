import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { message, type UiMessage } from '../../i18n';
import { documentErrorMessage } from '../../features/documents';
import type { SidebarPreferences } from '../../features/workspace';
import {
  toDesktopError,
  type DocumentFiles,
  type OpenBatch,
  type RestoredFolder,
  type WorkspaceRestoration,
} from '../../platform/contract';

interface StartupOptions {
  files: DocumentFiles;
  restore(snapshot: WorkspaceRestoration): void;
  restoreTree(folders: RestoredFolder[]): void;
  setExpanded(preferences: SidebarPreferences): void;
  setNotice(message: UiMessage): void;
}

export function useWorkspaceStartup({
  files,
  restore,
  restoreTree,
  setExpanded,
  setNotice,
}: StartupOptions) {
  const [generation, setGeneration] = useState<number | null>(null);
  const [starting, setStarting] = useState(true);
  const restoration = useRef<{
    files: DocumentFiles;
    response: Promise<WorkspaceRestoration>;
    applied: boolean;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (restoration.current?.files !== files) {
      restoration.current = { files, response: files.restoreWorkspace(), applied: false };
    }
    const request = restoration.current;
    void request.response
      .then((snapshot) => {
        if (cancelled || request.applied) return;
        request.applied = true;
        restore(snapshot);
        restoreTree(snapshot.folders);
        setExpanded({
          'file-tree': snapshot.sidebars.fileTree,
          outline: snapshot.sidebars.outline,
        });
        setGeneration(snapshot.generation);
        if (snapshot.issues[0]) setNotice(documentErrorMessage(snapshot.issues[0]));
      })
      .catch((error) => {
        if (!cancelled) setNotice(documentErrorMessage(toDesktopError(error).code));
      })
      .finally(() => {
        if (!cancelled) setStarting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [files, restore, restoreTree, setExpanded, setNotice]);

  return { generation, starting };
}

interface WorkspaceEvents {
  files: DocumentFiles;
  starting: boolean;
  blocked: boolean;
  addFiles(batch: OpenBatch): void;
  requestClose(): void;
  setNotice(message: UiMessage): void;
}

export function useWorkspaceEvents({
  files,
  starting,
  blocked,
  addFiles,
  requestClose,
  setNotice,
}: WorkspaceEvents) {
  const [openQueue, setOpenQueue] = useState<OpenBatch[]>([]);
  const close = useEffectEvent(requestClose);

  useEffect(() => {
    if (starting) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    function pull() {
      void files
        .takeOpenRequests()
        .then((batch) => {
          if (!cancelled && (batch.files.length || batch.failures.length))
            setOpenQueue((queue) => [...queue, batch]);
        })
        .catch((error) => {
          if (!cancelled) setNotice(documentErrorMessage(toDesktopError(error).code));
        });
    }
    void files
      .onOpenRequests(pull)
      .then((stop) => {
        if (cancelled) stop();
        else {
          unlisten = stop;
          pull();
        }
      })
      .catch(() => pull());
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [files, starting, setNotice]);

  const openQueued = useEffectEvent(() => {
    addFiles({
      files: openQueue.flatMap((batch) => batch.files),
      failures: openQueue.flatMap((batch) => batch.failures),
    });
    setOpenQueue((queue) => queue.slice(openQueue.length));
  });

  useEffect(() => {
    if (openQueue.length && !blocked) openQueued();
  }, [openQueue, blocked]);

  useEffect(() => {
    if (starting) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    void files
      .onCloseRequested(() => {
        if (!cancelled) close();
      })
      .then((stop) => {
        if (cancelled) stop();
        else unlisten = stop;
      })
      .catch(() => setNotice(message('workspace.closeEventsFailed')));
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [files, starting, setNotice]);
}
