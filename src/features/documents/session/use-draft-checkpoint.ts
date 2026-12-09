import { useEffect, useRef } from 'react';

import { toDesktopError } from '../../../platform/contract';

const IDLE_CHECKPOINT_DELAY_MS = 600;
const MAX_CHECKPOINT_DELAY_MS = 2_000;

interface DraftCheckpointOptions {
  fileId: string | undefined;
  dirty: boolean;
  paused: boolean;
  captureMarkdown(): { markdown: string; safeToSave: boolean; needsFormatReview?: boolean } | null;
  write(markdown: string): Promise<void>;
  reportError(message: string): void;
}

export function useDraftCheckpoint({
  fileId,
  dirty,
  paused,
  captureMarkdown,
  write,
  reportError,
}: DraftCheckpointOptions) {
  const pending = useRef<{ fileId: string; startedAt: number } | null>(null);

  useEffect(() => {
    if (!fileId || !dirty) {
      pending.current = null;
      return;
    }
    const now = performance.now();
    if (pending.current?.fileId !== fileId) pending.current = { fileId, startedAt: now };
    if (paused) return;

    // 每次提交编辑都重设空闲计时，但连续输入不能一直推迟最近的可恢复版本。
    const remaining = pending.current.startedAt + MAX_CHECKPOINT_DELAY_MS - now;
    let current = true;
    const timer = window.setTimeout(
      () => {
        try {
          const snapshot = captureMarkdown();
          pending.current = null;
          if (!snapshot) return;
          if (!snapshot.safeToSave || snapshot.needsFormatReview) {
            reportError('当前编辑无法生成保真的草稿，之前的草稿仍保留。');
            return;
          }
          void write(snapshot.markdown).catch((error: unknown) => {
            if (!current) return;
            const code = toDesktopError(error).code;
            if (code === 'recoveryIncompatible' || code === 'draftInUse') {
              reportError('已有恢复草稿仍然保留。请手动保存当前文档。');
            } else {
              reportError('暂时无法保存本地草稿。');
            }
          });
        } catch {
          pending.current = null;
          if (current) reportError('暂时无法生成本地草稿。');
        }
      },
      Math.max(0, Math.min(IDLE_CHECKPOINT_DELAY_MS, remaining)),
    );

    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [captureMarkdown, dirty, fileId, paused, reportError, write]);
}
