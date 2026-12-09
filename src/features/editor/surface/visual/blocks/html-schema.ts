import { htmlSchema } from '@milkdown/kit/preset/commonmark';
import { $nodeSchema, $remark } from '@milkdown/kit/utils';
import type { MarkdownNode } from '@milkdown/kit/transformer';

import { groupMarkdownHtml } from '../../../markdown/html-groups';

export const groupedHtml = $remark('lanternGroupedHtml', () => () => (tree, file) => {
  groupMarkdownHtml(tree as MarkdownNode, String(file));
});

export const inlineHtml = htmlSchema.extendSchema((original) => (ctx) => {
  const schema = original(ctx);
  return {
    ...schema,
    parseMarkdown: {
      ...schema.parseMarkdown,
      match: (node) => node.type === 'html' && !node.lanternHtmlBlock,
    },
  };
});

export const blockHtml = $nodeSchema('html_block', () => ({
  group: 'block',
  atom: true,
  selectable: true,
  attrs: { value: { default: '', validate: 'string' } },
  toDOM: (node) => [
    'div',
    { 'data-type': 'html-block', 'data-value': node.attrs.value },
    node.attrs.value,
  ],
  parseDOM: [
    {
      tag: 'div[data-type="html-block"]',
      getAttrs: (dom) => (dom instanceof HTMLElement ? { value: dom.dataset.value ?? '' } : false),
    },
  ],
  parseMarkdown: {
    match: (node) => node.type === 'html' && node.lanternHtmlBlock === true,
    runner: (state, node, type) => state.addNode(type, { value: node.value }),
  },
  toMarkdown: {
    match: (node) => node.type.name === 'html_block',
    runner: (state, node) => state.addNode('html', undefined, node.attrs.value),
  },
}));
