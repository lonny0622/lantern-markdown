import { memo, useCallback } from 'react';

import type { DocumentTab } from '../../features/documents';
import { EditorSurface, type EditorMode, type EditorSurfaceHandle } from '../../features/editor';

interface DocumentPaneProps {
  tab: DocumentTab;
  active: boolean;
  retained: boolean;
  copyText(text: string): Promise<void>;
  register(tabId: string, editor: EditorSurfaceHandle | null): void;
  markEdited(tabId: string): void;
  modeChanged(tabId: string, mode: EditorMode | null): void;
  compositionChanged(composing: boolean): void;
}

export const DocumentPane = memo(function DocumentPane({
  tab,
  active,
  retained,
  copyText,
  register,
  markEdited,
  modeChanged,
  compositionChanged,
}: DocumentPaneProps) {
  const tabId = tab.tabId;
  const setEditor = useCallback(
    (editor: EditorSurfaceHandle | null) => register(tabId, editor),
    [register, tabId],
  );
  const onEdit = useCallback(() => markEdited(tabId), [markEdited, tabId]);
  const onMode = useCallback(
    (mode: EditorMode | null) => modeChanged(tabId, mode),
    [modeChanged, tabId],
  );

  if (tab.markdown === null) return null;
  return (
    <EditorSurface
      active={active}
      retained={retained}
      ref={setEditor}
      markdown={tab.markdown}
      visualRecovery={tab.visualRecovery}
      copyText={copyText}
      initialOffset={tab.initialPosition.offset}
      preferredMode={tab.mode}
      onEdit={onEdit}
      onMode={onMode}
      onCompositionChange={compositionChanged}
    />
  );
});
