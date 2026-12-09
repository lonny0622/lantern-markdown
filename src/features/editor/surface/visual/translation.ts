import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { Plugin, PluginKey } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet, type EditorView } from '@milkdown/kit/prose/view';
import { $prose } from '@milkdown/kit/utils';

import type { ParagraphTranslation, TranslationParagraph } from '../contracts';

import './translation.css';

const translationKey = new PluginKey<DecorationSet>('lanternParagraphTranslations');
const EXCLUDED_BLOCK_TYPES = new Set(['code_block', 'table', 'html_block']);

export const paragraphTranslationPlugin = $prose(
  () =>
    new Plugin({
      key: translationKey,
      state: {
        init: () => DecorationSet.empty,
        apply(transaction, previous) {
          return (
            transaction.getMeta(translationKey) ??
            previous.map(transaction.mapping, transaction.doc)
          );
        },
      },
      props: { decorations: (state) => translationKey.getState(state) },
    }),
);

function paragraphText(node: ProseNode): string {
  if (node.type.name !== 'paragraph' && node.type.name !== 'heading') return '';
  const pieces: string[] = [];
  node.forEach((child) => {
    if (child.isText && !child.marks.some((mark) => mark.type.spec.code)) {
      pieces.push(child.text ?? '');
    } else {
      pieces.push(' ');
    }
  });
  return pieces.join('').replace(/\s+/g, ' ').trim();
}

export function readTranslationParagraphs(doc: ProseNode): TranslationParagraph[] {
  const paragraphs: TranslationParagraph[] = [];
  doc.descendants((node, position) => {
    if (EXCLUDED_BLOCK_TYPES.has(node.type.name)) return false;
    const text = paragraphText(node);
    if (text) paragraphs.push({ position, text });
    return !node.isTextblock;
  });
  return paragraphs;
}

function paragraphAt(doc: ProseNode, position: number) {
  const resolved = doc.resolve(position);
  for (let depth = resolved.depth; depth > 0; depth -= 1) {
    if (EXCLUDED_BLOCK_TYPES.has(resolved.node(depth).type.name)) return null;
  }
  return resolved.nodeAfter;
}

export function setParagraphTranslations(
  view: EditorView,
  translations: readonly ParagraphTranslation[],
) {
  const { doc } = view.state;
  const current = translationKey.getState(view.state);
  const marks: Decoration[] = [];
  const seen = new Set<number>();

  for (const { position, text, translation } of translations) {
    if (!Number.isInteger(position) || position < 0 || position >= doc.content.size) continue;
    const node = paragraphAt(doc, position);
    if (!node || !text || !translation || paragraphText(node) !== text || seen.has(position)) {
      continue;
    }
    seen.add(position);
    marks.push(
      Decoration.widget(
        position + node.nodeSize,
        () => {
          const element = document.createElement('div');
          element.className = 'editor-paragraph-translation';
          element.contentEditable = 'false';
          element.textContent = translation;
          return element;
        },
        { side: -1, ignoreSelection: true, key: `${position}:${translation}` },
      ),
    );
  }

  if (current === DecorationSet.empty && marks.length === 0) return;
  const next = DecorationSet.create(doc, marks);
  view.dispatch(view.state.tr.setMeta(translationKey, next).setMeta('addToHistory', false));
}
