import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';

import type { EditorMode, EditorSnapshot } from './surface/contracts';
import { createEditorSession, type EditorSession } from './surface/session';

import './surface/editor.css';

export interface EditorSurfaceHandle {
  capture(): EditorSnapshot | null;
  confirmSavedMarkdown(markdown: string): void;
  switchMode(): Promise<EditorMode | null>;
}

interface EditorSurfaceProps {
  markdown: string;
  onEdit: () => void;
  onMode: (mode: EditorMode | null) => void;
  onCompositionChange: (composing: boolean) => void;
  ref: Ref<EditorSurfaceHandle>;
}

export function EditorSurface({
  markdown,
  onEdit,
  onMode,
  onCompositionChange,
  ref,
}: EditorSurfaceProps) {
  const source = useRef<HTMLDivElement>(null);
  const visual = useRef<HTMLDivElement>(null);
  const session = useRef<EditorSession | null>(null);
  const compositionFrame = useRef(0);
  const [mode, setMode] = useState<EditorMode | null>(null);
  const [failed, setFailed] = useState(false);

  function finishComposition() {
    // WebKit 的组合输入事件先到达 React，编辑器随后同步落定的正文。
    if (session.current?.finishComposition() === false) {
      compositionFrame.current = requestAnimationFrame(finishComposition);
      return;
    }
    onCompositionChange(false);
  }

  useEffect(() => {
    if (!source.current || !visual.current) return;
    const editor = createEditorSession(
      { source: source.current, visual: visual.current },
      markdown,
      onEdit,
    );
    session.current = editor;
    void editor
      .start()
      .then((opened) => {
        if (opened && session.current === editor) setMode(opened);
      })
      .catch(() => {
        if (session.current === editor) setFailed(true);
      });
    return () => {
      session.current = null;
      editor.dispose();
    };
  }, [markdown, onEdit]);

  useEffect(() => {
    onMode(mode);
  }, [mode, onMode]);

  useEffect(
    () => () => {
      cancelAnimationFrame(compositionFrame.current);
      onCompositionChange(false);
    },
    [onCompositionChange],
  );

  useImperativeHandle(
    ref,
    () => ({
      capture: () => session.current?.capture() ?? null,
      confirmSavedMarkdown: (markdown) => session.current?.confirmSavedMarkdown(markdown),
      async switchMode() {
        const next = (await session.current?.switchMode()) ?? null;
        if (next) setMode(next);
        return next;
      },
    }),
    [],
  );

  return (
    <div
      className="editor-surface"
      onCompositionStartCapture={() => {
        cancelAnimationFrame(compositionFrame.current);
        session.current?.beginComposition();
        onCompositionChange(true);
      }}
      onCompositionEndCapture={() => {
        cancelAnimationFrame(compositionFrame.current);
        compositionFrame.current = requestAnimationFrame(finishComposition);
      }}
    >
      {failed && <p role="alert">编辑器未能打开。请重新打开文件。</p>}
      <div ref={visual} className="editor-surface__visual" />
      <div ref={source} className="editor-surface__source" />
    </div>
  );
}
