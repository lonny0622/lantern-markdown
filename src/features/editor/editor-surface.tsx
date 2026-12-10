import { useTranslation } from 'react-i18next';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';

import type { VisualRecovery } from '../../platform/contract';
import { refreshEditorLabels } from './localization';
import type { EditorHeading } from './outline/entries';
import type {
  EditorMode,
  EditorSnapshot,
  HistoryAction,
  LinkEdit,
  ParagraphTranslation,
  TranslationParagraph,
} from './surface/contracts';
import { createEditorSession, type EditorSession } from './surface/session';

import './surface/editor.css';

const RELEASE_VIEW_DELAY_MS = 180;

export interface EditorSurfaceHandle {
  ready(): boolean;
  focus(): void;
  insertTable(): boolean;
  beginLinkEdit(anchor?: HTMLAnchorElement): LinkEdit | null;
  runHistory(action: HistoryAction): boolean;
  readTranslationParagraphs(): TranslationParagraph[];
  setParagraphTranslations(translations: readonly ParagraphTranslation[]): void;
  readHeadings(): EditorHeading[] | null;
  headingTop(position: number): number | null;
  anchorTop(fragment: string): number | null;
  capture(): EditorSnapshot | null;
  confirmSavedMarkdown(markdown: string): void;
  switchMode(): Promise<EditorMode | null>;
}

interface EditorSurfaceProps {
  active: boolean;
  retained: boolean;
  markdown: string;
  initialOffset: number;
  preferredMode: EditorMode | null;
  visualRecovery?: VisualRecovery;
  copyText(text: string): Promise<void>;
  onEdit: () => void;
  onMode: (mode: EditorMode | null) => void;
  onCompositionChange: (composing: boolean) => void;
  ref: Ref<EditorSurfaceHandle>;
}

export function EditorSurface({
  active,
  retained,
  markdown,
  initialOffset,
  preferredMode,
  visualRecovery,
  copyText,
  onEdit,
  onMode,
  onCompositionChange,
  ref,
}: EditorSurfaceProps) {
  const { t, i18n } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement | null>(null);
  const session = useRef<EditorSession | null>(null);
  const start = useRef({ markdown, initialOffset, preferredMode, visualRecovery, copyText });
  const callbacks = useRef({ onEdit, onMode });
  const compositionFrame = useRef(0);

  useLayoutEffect(() => {
    callbacks.current = { onEdit, onMode };
  }, [onEdit, onMode]);
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    const holder = document.createElement('div');
    const visual = document.createElement('div');
    const source = document.createElement('div');
    visual.className = 'editor-surface__visual';
    source.className = 'editor-surface__source';
    holder.append(visual, source);
    container.current = holder;
    const initial = start.current;
    const editor = createEditorSession(
      { source, visual },
      initial.markdown,
      initial.initialOffset,
      initial.preferredMode,
      () => callbacks.current.onEdit(),
      initial.copyText,
      initial.visualRecovery,
    );
    session.current = editor;
    void editor
      .start()
      .then((opened) => {
        if (opened && session.current === editor) callbacks.current.onMode(opened);
      })
      .catch(() => {
        if (session.current === editor) {
          setFailed(true);
          callbacks.current.onMode(null);
        }
      });
    return () => {
      holder.remove();
      container.current = null;
      session.current = null;
      editor.dispose();
    };
  }, []);

  useLayoutEffect(() => {
    const holder = container.current;
    const editor = session.current;
    if (!holder || !editor) return;
    if (retained && host.current && holder.parentNode !== host.current) {
      host.current.append(holder);
    }
    if (active) editor.setViewRetained(true);
    editor.setActive(active);
    if (retained) return;
    // 把销毁大型 DOM 的工作放到标签切换完成后。
    const timer = window.setTimeout(() => {
      holder.remove();
      editor.setViewRetained(false);
    }, RELEASE_VIEW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [active, retained]);

  useLayoutEffect(() => {
    if (container.current) refreshEditorLabels(container.current);
  }, [i18n.resolvedLanguage]);

  function finishComposition() {
    if (session.current?.finishComposition() === false) {
      compositionFrame.current = requestAnimationFrame(finishComposition);
      return;
    }
    onCompositionChange(false);
  }

  useEffect(
    () => () => {
      cancelAnimationFrame(compositionFrame.current);
      if (active) onCompositionChange(false);
    },
    [active, onCompositionChange],
  );

  useImperativeHandle(
    ref,
    () => ({
      ready: () => session.current?.ready() ?? false,
      focus: () => session.current?.focus(),
      insertTable: () => session.current?.insertTable() ?? false,
      beginLinkEdit: (anchor) => session.current?.beginLinkEdit(anchor) ?? null,
      runHistory: (action) => session.current?.runHistory(action) ?? false,
      readTranslationParagraphs: () => session.current?.readTranslationParagraphs() ?? [],
      setParagraphTranslations: (translations) =>
        session.current?.setParagraphTranslations(translations),
      readHeadings: () => session.current?.readHeadings() ?? null,
      headingTop: (position) => session.current?.headingTop(position) ?? null,
      anchorTop: (fragment) => session.current?.anchorTop(fragment) ?? null,
      capture: () => session.current?.capture() ?? null,
      confirmSavedMarkdown: (markdown) => session.current?.confirmSavedMarkdown(markdown),
      async switchMode() {
        const next = (await session.current?.switchMode()) ?? null;
        if (next) onMode(next);
        return next;
      },
    }),
    [onMode],
  );

  return (
    <div
      className="editor-surface"
      hidden={!active}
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
      {failed &&
        (visualRecovery ? (
          <div role="alert">
            <p>{t('editor.recoveryUnsupported')}</p>
            <details>
              <summary>{t('editor.viewRecovery')}</summary>
              <label>
                {t('editor.originalMarkdown')}
                <textarea readOnly value={markdown} />
              </label>
              <label>
                {t('editor.visualDraftStructure')}
                <textarea readOnly value={visualRecovery.documentJson} />
              </label>
            </details>
          </div>
        ) : (
          <p role="alert">{t('editor.openFailed')}</p>
        ))}
      <div ref={host} />
    </div>
  );
}
