import type { VisualRecovery } from '../../../platform/contract';

import type {
  EditorInstance,
  EditorMode,
  EditorSnapshot,
  HistoryAction,
  OnEdit,
  ParagraphTranslation,
} from './contracts';
import { shouldOpenAsSource } from './markdown-text';

interface SurfaceElements {
  source: HTMLElement;
  visual: HTMLElement;
}

export function createEditorSession(
  elements: SurfaceElements,
  markdown: string,
  offset: number,
  preferredMode: EditorMode | null,
  onEdit: OnEdit,
  copyText: (text: string) => Promise<void>,
  recovery?: VisualRecovery,
) {
  const initial: EditorSnapshot = {
    markdown,
    offset,
    safeToSave: true,
    ...(recovery && { visualRecovery: { originalMarkdown: markdown, structure: recovery } }),
  };
  const instances: Partial<Record<EditorMode, EditorInstance>> = {};
  const modeMarkdown: Partial<Record<EditorMode, string>> = {};
  let mode: EditorMode = recovery
    ? 'visual'
    : shouldOpenAsSource(markdown)
      ? 'source'
      : (preferredMode ?? 'visual');
  let busy = false;
  let composing = false;
  let disposed = false;
  let active = false;
  let retainView = true;
  let editRevision = 0;
  let confirmedMarkdown: string | undefined;
  let cached:
    | { editor: EditorInstance; revision: number; selection: string; snapshot: EditorSnapshot }
    | undefined;

  for (const element of Object.values(elements)) {
    element.inert = true;
    element.hidden = true;
  }

  function capture(editor: EditorInstance) {
    const selection = editor.selectionKey();
    if (
      cached?.editor === editor &&
      cached.revision === editRevision &&
      cached.selection === selection
    ) {
      return cached.snapshot;
    }
    const snapshot = editor.capture();
    const checked =
      snapshot.safeToSave && snapshot.needsFormatReview && snapshot.markdown === confirmedMarkdown
        ? { ...snapshot, needsFormatReview: false }
        : snapshot;
    cached = { editor, revision: editRevision, selection, snapshot: checked };
    return checked;
  }

  async function show(next: EditorMode, snapshot: EditorSnapshot, canActivate = () => true) {
    if (busy || disposed) return null;
    busy = true;
    try {
      const previous = instances[next];
      if (!previous || modeMarkdown[next] !== snapshot.markdown) {
        if (previous) {
          delete instances[next];
          await previous.destroy();
        }
        if (disposed) return null;

        const instance = await mountEditor(
          next,
          elements,
          snapshot,
          () => {
            if (disposed || !active || mode !== next) return;
            editRevision += 1;
            onEdit();
          },
          copyText,
        );
        if (disposed || !canActivate()) {
          await instance.destroy();
          if (!disposed) throw new Error('document-changed-during-switch');
          return null;
        }
        instances[next] = instance;
        if (!retainView) instance.setViewRetained?.(false);
      } else {
        previous.setViewRetained?.(true);
        previous.select(snapshot.offset, snapshot.markdown);
      }
      // 离开模式时已拿到编辑后的原文，另一侧离屏时不需要再次序列化来核对。
      modeMarkdown[mode] = snapshot.markdown;
      modeMarkdown[next] = snapshot.markdown;
      // 编辑会话同步交接可见性和焦点，React 只订阅当前模式。
      if (next !== mode) instances[mode]?.setParagraphTranslations?.([]);
      elements[mode].inert = true;
      elements[mode].hidden = true;
      mode = next;
      elements[mode].hidden = false;
      elements[mode].inert = false;
      if (active) instances[mode]?.focus();
      return mode;
    } finally {
      busy = false;
    }
  }

  return {
    ready: () => instances[mode] !== undefined,
    insertTable: () => !busy && !composing && (instances[mode]?.insertTable?.() ?? false),
    beginLinkEdit(anchor?: HTMLAnchorElement) {
      const editor = instances[mode];
      if (!active || busy || composing || editor?.isComposing()) return null;
      return editor?.beginLinkEdit?.(anchor) ?? null;
    },
    runHistory(action: HistoryAction) {
      const editor = instances[mode];
      return (
        !busy &&
        !composing &&
        active &&
        !!editor &&
        !editor.isComposing() &&
        editor.runHistory(action)
      );
    },
    readTranslationParagraphs: () => {
      const editor = instances[mode];
      if (busy || composing || !active || editor?.isComposing()) return [];
      return editor?.readTranslationParagraphs?.() ?? [];
    },
    setParagraphTranslations(translations: readonly ParagraphTranslation[]) {
      if (!busy && !composing && active) instances[mode]?.setParagraphTranslations?.(translations);
    },
    readHeadings: () => instances[mode]?.readHeadings() ?? null,
    headingTop: (position: number) => instances[mode]?.headingTop(position) ?? null,
    anchorTop: (fragment: string) => instances[mode]?.anchorTop?.(fragment) ?? null,
    focus() {
      if (active) instances[mode]?.focus();
    },
    async start() {
      if (mode === 'visual') {
        try {
          return await show('visual', initial);
        } catch (error) {
          if (recovery) throw error;
          // 解析失败时以原始源码打开，编辑器初始化不能破坏文件内容。
        }
      }
      return show('source', initial);
    },
    async switchMode() {
      const current = instances[mode];
      if (busy || disposed || composing || !current || current.isComposing()) return null;
      const snapshot = capture(current);
      if (!snapshot.safeToSave) throw new Error('unsafe-visual-markdown');
      if (snapshot.needsFormatReview) throw new Error('format-review-required');
      const next = mode === 'visual' ? 'source' : 'visual';
      if (next === 'visual' && shouldOpenAsSource(snapshot.markdown)) {
        throw new Error('source-only-markdown');
      }
      const revision = editRevision;
      // 异步加载另一编辑器期间，原编辑器仍可提交正文或进入组合输入。
      return show(
        next,
        snapshot,
        () => revision === editRevision && !composing && !current.isComposing(),
      );
    },
    capture() {
      const active = instances[mode];
      if (busy || composing || !active || active.isComposing()) return null;
      try {
        return capture(active);
      } catch {
        return null;
      }
    },
    confirmSavedMarkdown(markdown: string) {
      confirmedMarkdown = markdown;
      cached = undefined;
      instances[mode]?.confirmSavedMarkdown?.(markdown);
    },
    setActive(isActive: boolean) {
      if (active === isActive) return;
      active = isActive;
      // 工作区会另行恢复标签滚动位置，激活时只恢复焦点。
      if (isActive) instances[mode]?.focus(false);
      else instances[mode]?.setParagraphTranslations?.([]);
    },
    setViewRetained(retained: boolean) {
      if (retainView === retained) return;
      retainView = retained;
      if (retained) {
        instances[mode]?.setViewRetained?.(true);
      } else {
        for (const instance of Object.values(instances)) instance.setViewRetained?.(false);
      }
    },
    beginComposition() {
      composing = true;
      instances[mode]?.beginComposition();
    },
    finishComposition() {
      const active = instances[mode];
      if (active?.isComposing()) return false;
      active?.finishComposition();
      composing = false;
      return true;
    },
    dispose() {
      disposed = true;
      for (const instance of Object.values(instances)) {
        void Promise.resolve(instance?.destroy()).catch(console.error);
      }
    },
  };
}

async function mountEditor(
  mode: EditorMode,
  elements: SurfaceElements,
  snapshot: EditorSnapshot,
  onEdit: OnEdit,
  copyText: (text: string) => Promise<void>,
): Promise<EditorInstance> {
  if (mode === 'visual') {
    const { createVisualEditor } = await import('./visual');
    return createVisualEditor(elements.visual, snapshot, onEdit, copyText);
  }
  const { createSourceEditor } = await import('./source');
  return createSourceEditor(elements.source, snapshot, onEdit);
}

export type EditorSession = ReturnType<typeof createEditorSession>;
