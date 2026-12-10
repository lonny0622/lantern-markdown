import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { Plugin, PluginKey } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet, type EditorView } from '@milkdown/kit/prose/view';
import { $prose } from '@milkdown/kit/utils';

import { labelEditorElement } from '../../localization';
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

function renderTranslation(paragraph: ParagraphTranslation): HTMLElement {
  const element = document.createElement('div');
  element.className = 'editor-paragraph-translation';
  element.contentEditable = 'false';
  if (paragraph.status === 'ready') {
    element.textContent = paragraph.translation;
    return element;
  }

  element.classList.add(`editor-paragraph-translation--${paragraph.status}`);
  if (paragraph.status === 'pending') {
    labelEditorElement(
      element,
      paragraph.retrying ? 'translation.retrying' : 'translation.waiting',
    );
    if (paragraph.retrying) element.classList.add('editor-paragraph-translation--retrying');
    return element;
  }

  const badge = document.createElement('span');
  badge.className = 'editor-paragraph-translation__failure-icon';
  badge.setAttribute('aria-hidden', 'true');
  badge.textContent = '!';
  const message = document.createElement('span');
  message.textContent = paragraph.message;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'button button--outline';
  labelEditorElement(retry, 'common.retry');
  labelEditorElement(retry, 'translation.retryParagraph', 'aria-label');
  retry.disabled = !paragraph.retry;
  if (paragraph.retry) retry.addEventListener('click', paragraph.retry);
  element.append(badge, message, retry);
  return element;
}

function translationKeyFor(paragraph: ParagraphTranslation): string {
  switch (paragraph.status) {
    case 'ready':
      return `${paragraph.position}:ready:${paragraph.translation}`;
    case 'pending':
      return `${paragraph.position}:pending:${paragraph.retrying}`;
    case 'failed':
      return `${paragraph.position}:failed:${!!paragraph.retry}:${paragraph.text}:${paragraph.message}`;
  }
}

export function setParagraphTranslations(
  view: EditorView,
  translations: readonly ParagraphTranslation[],
) {
  const { doc } = view.state;
  const current = translationKey.getState(view.state);
  const marks: Decoration[] = [];
  const seen = new Set<number>();

  for (const paragraph of translations) {
    const { position, text } = paragraph;
    if (!Number.isInteger(position) || position < 0 || position >= doc.content.size) continue;
    const node = paragraphAt(doc, position);
    if (!node || !text || paragraphText(node) !== text || seen.has(position)) {
      continue;
    }
    if (paragraph.status === 'ready' && !paragraph.translation) continue;
    seen.add(position);
    marks.push(
      Decoration.widget(position + node.nodeSize, () => renderTranslation(paragraph), {
        side: -1,
        ignoreSelection: true,
        stopEvent: (event) => event.target instanceof HTMLButtonElement,
        key: translationKeyFor(paragraph),
      }),
    );
  }

  if (current === DecorationSet.empty && marks.length === 0) return;
  const next = DecorationSet.create(doc, marks);
  view.dispatch(view.state.tr.setMeta(translationKey, next).setMeta('addToHistory', false));
}
