import { defaultKeymap, history, historyKeymap, redo, undo } from '@codemirror/commands';
import { markdown as markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tags } from '@lezer/highlight';

import { i18n } from '../../../../i18n';
import type { EditorInstance, EditorSnapshot, OnEdit } from '../contracts';
import { trackCommittedEdits } from '../edit-tracker';
import { splitMarkdown } from '../markdown-text';
import { readSourceHeadings } from './headings';
import { sourceCodeHighlight } from './highlight';

const sourceHighlighting = HighlightStyle.define([
  { tag: [tags.heading, tags.strong], fontWeight: '600' },
  { tag: [tags.keyword, tags.operatorKeyword], color: 'var(--ln-color-syntax-keyword)' },
  { tag: [tags.string, tags.regexp], color: 'var(--ln-color-syntax-string)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--ln-color-syntax-number)' },
  { tag: [tags.function(tags.variableName), tags.url], color: 'var(--ln-color-syntax-function)' },
  { tag: tags.comment, color: 'var(--ln-color-syntax-comment)' },
  { tag: [tags.processingInstruction, tags.meta], color: 'var(--ln-color-syntax-markdown)' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
]);

export function createSourceEditor(
  parent: HTMLElement,
  initial: EditorSnapshot,
  onEdit: OnEdit,
): EditorInstance {
  const { bom, body, lineSeparator, canPreserveLineEndings } = splitMarkdown(initial.markdown);
  const contentAttributes = new Compartment();
  const sourceAttributes = () =>
    EditorView.contentAttributes.of({
      'aria-label': i18n.t('editor.markdownSource'),
      spellcheck: 'false',
    });
  const state = EditorState.create({
    doc: body,
    selection: { anchor: Math.min(initial.offset, body.replace(/\r\n?/g, '\n').length) },
    extensions: [
      contentAttributes.of(sourceAttributes()),
      EditorView.lineWrapping,
      markdownLanguage(),
      sourceCodeHighlight,
      syntaxHighlighting(sourceHighlighting),
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) tracker.update(update.state.doc);
      }),
    ],
  });
  const tracker = trackCommittedEdits(state.doc, onEdit);
  const view = new EditorView({ parent, state });
  const updateLanguage = () =>
    view.dispatch({ effects: contentAttributes.reconfigure(sourceAttributes()) });
  i18n.on('languageChanged', updateLanguage);
  const baseline = view.state.doc;
  let needsLineEndingReview = !canPreserveLineEndings;
  return {
    runHistory: (action) => (action === 'undo' ? undo(view) : redo(view)),
    capture() {
      const unchanged = view.state.doc.eq(baseline);
      return {
        markdown: unchanged
          ? initial.markdown
          : bom + view.state.doc.sliceString(0, view.state.doc.length, lineSeparator),
        offset: view.state.selection.main.head,
        safeToSave: true,
        needsFormatReview: !unchanged && needsLineEndingReview,
      };
    },
    confirmSavedMarkdown(markdown) {
      if (markdown !== initial.markdown) needsLineEndingReview = false;
    },
    readHeadings: () => readSourceHeadings(view.state),
    headingTop(position) {
      if (position > view.state.doc.length) return null;
      return view.documentTop + view.lineBlockAt(position).top;
    },
    selectionKey() {
      const { anchor, head } = view.state.selection.main;
      return `${anchor}:${head}`;
    },
    isComposing: () => view.composing || view.compositionStarted,
    beginComposition: tracker.beginComposition,
    finishComposition: tracker.finishComposition,
    select(offset) {
      view.dispatch({ selection: { anchor: Math.min(offset, view.state.doc.length) } });
    },
    focus(scrollToSelection = true) {
      view.focus();
      if (scrollToSelection) {
        view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head) });
      }
    },
    destroy() {
      i18n.off('languageChanged', updateLanguage);
      view.destroy();
    },
  };
}
