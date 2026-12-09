import { ensureSyntaxTree, type syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';

import type { EditorHeading } from '../../outline/entries';

const HEADING_NODE = /^(ATX|Setext)Heading([1-6])$/;
const OUTLINE_PARSE_BUDGET_MS = 20;

type MarkdownTree = ReturnType<typeof syntaxTree>;

function sourceHeadings(tree: MarkdownTree, state: EditorState): EditorHeading[] {
  const headings: EditorHeading[] = [];
  tree.iterate({
    enter(node) {
      const match = HEADING_NODE.exec(node.name);
      if (!match) return;
      const markers = node.node.getChildren('HeaderMark');
      const opening = markers[0];
      const closing = markers.at(-1);
      const isSetext = match[1] === 'Setext';
      const from = isSetext ? node.from : (opening?.to ?? node.from);
      const to = isSetext || closing !== opening ? (closing?.from ?? node.to) : node.to;
      const title = state.sliceDoc(from, to).trim().replace(/\s+/g, ' ');
      if (title) headings.push({ level: Number(match[2]), title, position: node.from });
      return false;
    },
  });
  return headings;
}

export function readSourceHeadings(state: EditorState): EditorHeading[] | null {
  const tree = ensureSyntaxTree(state, state.doc.length, OUTLINE_PARSE_BUDGET_MS);
  return tree ? sourceHeadings(tree, state) : null;
}
