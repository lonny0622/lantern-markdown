import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

import { message, type UiMessage } from '../../../i18n';
import type {
  DocumentFiles,
  WorkspaceCheckpoint,
  WorkspaceDraft,
} from '../../../platform/contract';

const IDLE_MS = 600;
const MAX_DELAY_MS = 2_000;

type CheckpointContents = Omit<WorkspaceCheckpoint, 'generation' | 'sequence'>;

interface CheckpointOptions {
  files: DocumentFiles;
  generation: number | null;
  blocked: boolean;
  capture(): CheckpointContents;
  report(message: UiMessage): void;
}

export function useWorkspaceCheckpoint(options: CheckpointOptions) {
  const latest = useRef(options);
  const pending = useRef({ sequence: 0, idle: 0, deadline: 0, changed: false });
  const writes = useRef(Promise.resolve(true));
  const committed = useRef({ generation: 0, drafts: new Map<string, WorkspaceDraft>() });

  useLayoutEffect(() => {
    latest.current = options;
  });

  const flush = useCallback(() => {
    const { files, generation, blocked, capture, report } = latest.current;
    const state = pending.current;
    clearTimeout(state.idle);
    clearTimeout(state.deadline);
    state.deadline = 0;
    if (generation === null || blocked) return Promise.resolve(false);
    if (!state.changed) return writes.current;
    const checkpoint = { ...capture(), generation, sequence: ++state.sequence };
    state.changed = false;
    writes.current = writes.current.then(async () => {
      try {
        const previous =
          committed.current.generation === generation ? committed.current.drafts : new Map();
        const receipt = await files.checkpointWorkspace({
          ...checkpoint,
          tabs: checkpoint.tabs.map((tab) =>
            tab.draft && previous.get(tab.tabId) === tab.draft
              ? { ...tab, draft: null, retainDraft: true }
              : tab,
          ),
        });
        const failed = new Set(receipt.draftFailures.map((failure) => failure.tabId));
        const drafts = new Map<string, WorkspaceDraft>();
        for (const tab of checkpoint.tabs) {
          if (tab.draft && !failed.has(tab.tabId)) drafts.set(tab.tabId, tab.draft);
        }
        committed.current = { generation, drafts };
        if (failed.size === 0) return true;
        state.changed = true;
        const names = checkpoint.tabs
          .filter((tab) => failed.has(tab.tabId))
          .map((tab) => tab.title);
        report(message('workspace.checkpointPartial', { names }));
        return false;
      } catch {
        state.changed = true;
        report(message('workspace.checkpointFailed'));
        return false;
      }
    });
    return writes.current;
  }, []);

  const request = useCallback(() => {
    const state = pending.current;
    state.changed = true;
    if (latest.current.generation === null || latest.current.blocked) return;
    clearTimeout(state.idle);
    state.idle = window.setTimeout(() => void flush(), IDLE_MS);
    if (!state.deadline) state.deadline = window.setTimeout(() => void flush(), MAX_DELAY_MS);
  }, [flush]);

  useEffect(() => {
    const state = pending.current;
    return () => {
      clearTimeout(state.idle);
      clearTimeout(state.deadline);
    };
  }, []);

  return { flush, request };
}
