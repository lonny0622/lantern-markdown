import type { VisualRecovery, WorkspaceDraftContent } from '../../../platform/contract';

import type { EditorHeading } from '../outline/entries';

export type EditorMode = 'visual' | 'source';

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
  confirmSavedMarkdown?(markdown: string): void;
  isComposing(): boolean;
  beginComposition(): void;
  finishComposition(): void;
  select(offset: number): void;
  focus(): void;
  insertTable?(): boolean;
  destroy(): void | Promise<void>;
}

export type OnEdit = () => void;
