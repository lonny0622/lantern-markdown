import type { MarkdownNode } from '@milkdown/kit/transformer';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

import { groupMarkdownHtml } from '../markdown/html-groups';

export interface PreviewBlock {
  kind: 'mermaid' | 'html';
  source: string;
  offset: number;
}

const parser = unified().use(remarkParse).use(remarkGfm);

export function previewBlocks(markdown: string): PreviewBlock[] {
  const tree = parser.parse(markdown) as MarkdownNode;
  groupMarkdownHtml(tree, markdown);
  const blocks: PreviewBlock[] = [];

  function collect(node: MarkdownNode) {
    const offset = node.position?.start.offset ?? 0;
    if (
      node.type === 'code' &&
      typeof node.lang === 'string' &&
      node.lang.toLowerCase() === 'mermaid'
    ) {
      blocks.push({ kind: 'mermaid', source: String(node.value ?? ''), offset });
    } else if (node.type === 'html' && node.lanternHtmlBlock && typeof node.value === 'string') {
      blocks.push({ kind: 'html', source: node.value, offset });
    }
    node.children?.forEach(collect);
  }

  collect(tree);
  return blocks;
}
