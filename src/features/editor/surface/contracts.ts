import type { VisualRecovery, WorkspaceDraftContent } from '../../../platform/contract';

import type { EditorHeading } from '../outline/entries';

export type EditorMode = 'visual' | 'source';
export type HistoryAction = 'undo' | 'redo';

export interface LinkEdit {
  address: string;
  label: string;
  anchor: { left: number; top: number; bottom: number };
  apply(address: string): 'applied' | 'invalid' | 'stale';
  restoreFocus(): void;
}

/** 位置使用当前可视文档的 ProseMirror 块起点，变更后须重新识别。 */
export interface TranslationParagraph {
  position: number;
  text: string;
}

export type ParagraphTranslation = TranslationParagraph &
  (
    | { status: 'pending'; retrying: boolean }
    | { status: 'ready'; translation: string }
    | { status: 'failed'; message: string; retry?: () => void }
  );

export interface EditorSnapshot {
  markdown: string;
  offset: number;
  safeToSave: boolean;
  needsFormatReview?: boolean;
  visualRecovery?: { originalMarkdown: string; structure: VisualRecovery };
}

export function recoveryContent(snapshot: EditorSnapshot | null): WorkspaceDraftContent | null {
  const recovery = snapshot?.visualRecovery;
  if (recovery) return { markdown: recovery.originalMarkdown, visualRecovery: recovery.structure };
  return snapshot?.safeToSave ? { markdown: snapshot.markdown } : null;
}

export interface EditorInstance {
  capture(): EditorSnapshot;
  selectionKey(): string;
  readHeadings(): EditorHeading[] | null;
  headingTop(position: number): number | null;
  anchorTop?(fragment: string): number | null;
  confirmSavedMarkdown?(markdown: string): void;
  isComposing(): boolean;
  beginComposition(): void;
  finishComposition(): void;
  readTranslationParagraphs?(): TranslationParagraph[];
  setParagraphTranslations?(translations: readonly ParagraphTranslation[]): void;
  select(offset: number, markdown: string): void;
  focus(scrollToSelection?: boolean): void;
  setViewRetained?(retained: boolean): void;
  runHistory(action: HistoryAction): boolean;
  insertTable?(): boolean;
  beginLinkEdit?(anchor?: HTMLAnchorElement): LinkEdit | null;
  destroy(): void | Promise<void>;
}

export type OnEdit = () => void;
