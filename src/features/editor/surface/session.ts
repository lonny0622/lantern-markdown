import type { EditorInstance, EditorMode, EditorSnapshot, OnEdit } from './contracts';
import { shouldOpenAsSource } from './markdown-text';

interface SurfaceElements {
  source: HTMLElement;
  visual: HTMLElement;
}

export function createEditorSession(elements: SurfaceElements, markdown: string, onEdit: OnEdit) {
  const initial: EditorSnapshot = { markdown, offset: 0, safeToSave: true };
  const instances: Partial<Record<EditorMode, EditorInstance>> = {};
  let mode: EditorMode = shouldOpenAsSource(markdown) ? 'source' : 'visual';
  let busy = false;
  let composing = false;
  let disposed = false;
  let editRevision = 0;
  let confirmedMarkdown: string | undefined;

  for (const element of Object.values(elements)) {
    element.inert = true;
    element.hidden = true;
  }

  function capture(active: EditorInstance) {
    const snapshot = active.capture();
    if (snapshot.needsFormatReview && snapshot.markdown === confirmedMarkdown) {
      return { ...snapshot, needsFormatReview: false };
    }
    return snapshot;
  }

  async function show(next: EditorMode, snapshot: EditorSnapshot, canActivate = () => true) {
    if (busy || disposed) return null;
    busy = true;
    try {
      const previous = instances[next];
      if (previous?.capture().markdown !== snapshot.markdown) {
        if (previous) {
          delete instances[next];
          await previous.destroy();
        }
        if (disposed) return null;

        const instance = await mountEditor(next, elements, snapshot, () => {
          if (disposed || mode !== next) return;
          editRevision += 1;
          onEdit();
        });
        if (disposed || !canActivate()) {
          await instance.destroy();
          if (!disposed) throw new Error('document-changed-during-switch');
          return null;
        }
        instances[next] = instance;
      } else {
        previous?.select(snapshot.offset);
      }
      // 编辑会话同步交接可见性和焦点，React 只订阅当前模式。
      elements[mode].inert = true;
      elements[mode].hidden = true;
      mode = next;
      elements[mode].hidden = false;
      elements[mode].inert = false;
      instances[mode]?.focus();
      return mode;
    } finally {
      busy = false;
    }
  }

  return {
    async start() {
      if (mode === 'visual') {
        try {
          return await show('visual', initial);
        } catch {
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
      return busy || composing || !active || active.isComposing() ? null : capture(active);
    },
    confirmSavedMarkdown(markdown: string) {
      confirmedMarkdown = markdown;
      instances[mode]?.confirmSavedMarkdown?.(markdown);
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
): Promise<EditorInstance> {
  if (mode === 'visual') {
    const { createVisualEditor } = await import('./visual');
    return createVisualEditor(elements.visual, snapshot, onEdit);
  }
  const { createSourceEditor } = await import('./source');
  return createSourceEditor(elements.source, snapshot, onEdit);
}

export type EditorSession = ReturnType<typeof createEditorSession>;
