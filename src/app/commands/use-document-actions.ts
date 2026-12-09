import { useState, type RefObject } from 'react';

import type { useDocumentSession } from '../../features/documents';
import type { EditorSurfaceHandle } from '../../features/editor';

export type DocumentDecision =
  | { type: 'discard'; recovered: boolean }
  | { type: 'review'; original: string | null; candidate: string }
  | { type: 'recover-source'; original: string | null; candidate: string };

interface DocumentActionOptions {
  documents: ReturnType<typeof useDocumentSession>;
  editor: RefObject<EditorSurfaceHandle | null>;
  composing: boolean;
  switching: boolean;
  setSwitching(value: boolean): void;
  resetMode(): void;
}

export function useDocumentActions({
  documents,
  editor,
  composing,
  switching,
  setSwitching,
  resetMode,
}: DocumentActionOptions) {
  const [documentDecision, setDocumentDecision] = useState<DocumentDecision | null>(null);

  function requestOpenDocument() {
    if (composing || documentDecision) return;
    if (documents.dirty) {
      setDocumentDecision({ type: 'discard', recovered: documents.recovered });
      return;
    }
    void openDocument();
  }

  async function openDocument(options?: Parameters<typeof documents.open>[0]) {
    if (await documents.open(options)) resetMode();
  }

  function requestSaveDocument() {
    if (documentDecision) return;
    if (documents.document?.recoveryUnverified) {
      documents.setNotice('旧版草稿可复制查看，无法直接写回原文件。');
      return;
    }
    const snapshot = editor.current?.capture();
    if (!snapshot) {
      documents.setNotice('请先结束当前输入，再保存。');
      return;
    }
    if (!snapshot.safeToSave || snapshot.needsFormatReview) {
      setDocumentDecision({
        type: snapshot.safeToSave ? 'review' : 'recover-source',
        original: documents.document?.savedMarkdown ?? null,
        candidate: snapshot.markdown,
      });
      return;
    }
    void saveDocument(snapshot.markdown);
  }

  async function saveDocument(markdown: string) {
    if (await documents.save(markdown)) editor.current?.confirmSavedMarkdown(markdown);
  }

  function resolveDocumentDecision(confirmed: boolean) {
    const decision = documentDecision;
    setDocumentDecision(null);
    if (!confirmed || !decision) return;
    if (decision.type === 'discard') {
      void openDocument({ discardCurrentDraft: true });
    } else if (decision.type === 'review') {
      const current = editor.current?.capture();
      if (current?.safeToSave && current.markdown === decision.candidate) {
        void saveDocument(current.markdown);
      } else {
        documents.setNotice('正文已更新，请重新核对保存版本。');
      }
    }
  }

  async function switchMode() {
    if (!editor.current || switching) return;
    documents.setNotice(null);
    setSwitching(true);
    try {
      if (!(await editor.current.switchMode()))
        documents.setNotice('请先结束当前输入，再切换模式。');
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      switch (reason) {
        case 'source-only-markdown':
          documents.setNotice('此文件含需要保留的语法，样机使用源码模式。');
          break;
        case 'document-changed-during-switch':
          documents.setNotice('切换期间正文有新编辑或正在组字，请再次切换。');
          break;
        case 'unsafe-visual-markdown':
        case 'format-review-required':
          requestSaveDocument();
          break;
        default:
          console.error('Editor mode switch failed', error);
          documents.setNotice('无法安全切换编辑模式，当前编辑仍保留。');
      }
    } finally {
      setSwitching(false);
    }
  }

  return {
    documentDecision,
    requestOpenDocument,
    requestSaveDocument,
    resolveDocumentDecision,
    switchMode,
  };
}
