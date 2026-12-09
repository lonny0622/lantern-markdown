export type EditorMode = 'visual' | 'source';

export interface EditorSnapshot {
  markdown: string;
  offset: number;
  safeToSave: boolean;
  needsFormatReview?: boolean;
}

export interface EditorInstance {
  capture(): EditorSnapshot;
  confirmSavedMarkdown?(markdown: string): void;
  isComposing(): boolean;
  beginComposition(): void;
  finishComposition(): void;
  select(offset: number): void;
  focus(): void;
  destroy(): void | Promise<void>;
}

export type OnEdit = () => void;
