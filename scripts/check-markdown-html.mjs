import { strict as assert } from 'node:assert';

import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

import { groupMarkdownHtml } from '../src/features/editor/markdown/html-groups.ts';

const parser = unified().use(remarkParse).use(remarkGfm);
const details = [
  '<details>',
  '<summary>Example</summary>',
  '',
  '| Key | Value |',
  '| --- | --- |',
  '| one | two |',
  '',
  '</details>',
];

function parse(markdown) {
  const tree = parser.parse(markdown);
  groupMarkdownHtml(tree, markdown);
  return tree.children;
}

const [standalone] = parse(details.join('\n'));
assert.equal(standalone.value, details.join('\n'));
assert.equal(standalone.lanternHtmlBlock, true);

const [quote] = parse(details.map((line) => `> ${line}`.trimEnd()).join('\n'));
assert.deepEqual(
  quote.children.map((node) => node.type),
  ['html', 'table', 'html'],
);
assert.equal(quote.children[0].value, '<details>\n<summary>Example</summary>');
assert.equal(quote.children[2].value, '</details>');

const [list] = parse(['- Item', '', ...details.map((line) => `  ${line}`.trimEnd())].join('\n'));
const item = list.children[0];
assert.deepEqual(
  item.children.map((node) => node.type),
  ['paragraph', 'html', 'table', 'html'],
);
assert.equal(item.children[1].value, '<details>\n<summary>Example</summary>');

const [ordered] = parse(
  ['1. Item', '', ...details.map((line) => `   ${line}`.trimEnd())].join('\n'),
);
assert.deepEqual(
  ordered.children[0].children.map((node) => node.type),
  ['paragraph', 'html', 'table', 'html'],
);

const [inlineQuote] = parse('> Text <u>same line</u> and <strong>wrapped\n> text</strong>');
const inlineNodes = inlineQuote.children[0].children.filter((node) => node.type === 'html');
assert.deepEqual(
  inlineNodes.map((node) => node.value),
  ['<u>same line</u>', '<strong>', '</strong>'],
);

const wrapped = parse('<div>\n\n# Editable heading\n\n</div>');
assert.deepEqual(
  wrapped.map((node) => node.type),
  ['html', 'heading', 'html'],
);

const commented = ['<details>', '', '<!-- </details> -->', '', 'Before close', '', '</details>'];
assert.equal(parse(commented.join('\n'))[0].value, commented.join('\n'));

const unmatched = {
  type: 'root',
  children: Array.from({ length: 30_000 }, () => ({ type: 'html', value: '<details>' })),
};
groupMarkdownHtml(unmatched, '');
assert.equal(unmatched.children.length, 30_000);

const long = '<details>\n\n' + 'a'.repeat(100_000) + '\n\n</details>';
assert.deepEqual(
  parse(long).map((node) => node.type),
  ['html', 'paragraph', 'html'],
);

console.log('Markdown HTML grouping fixtures passed.');
