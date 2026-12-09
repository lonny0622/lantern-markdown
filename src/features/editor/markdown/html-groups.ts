import type { MarkdownNode } from '@milkdown/kit/transformer';

const INLINE_PARENTS = new Set([
  'paragraph',
  'heading',
  'emphasis',
  'strong',
  'delete',
  'link',
  'tableCell',
]);
const PAIRED_BLOCK_TAGS = new Set(['details', 'table']);
const PAIRED_INLINE_TAGS = new Set([
  'a',
  'abbr',
  'b',
  'code',
  'del',
  'em',
  'i',
  'ins',
  'kbd',
  'mark',
  's',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'u',
]);
const MAX_SCANNED_HTML_CHARS = 512_000;
const MAX_GROUPED_HTML_CHARS = 100_000;
const HTML_TOKEN =
  /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][\w-]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/gi;

function matchFragments(children: MarkdownNode[], tags: ReadonlySet<string>) {
  const endByStart = new Map<number, number>();
  const openByTag = new Map<string, { index: number; startsFragment: boolean }[]>();
  let scanned = 0;
  for (const [index, item] of children.entries()) {
    if (item?.type !== 'html' || typeof item.value !== 'string') continue;
    scanned += item.value.length;
    if (scanned > MAX_SCANNED_HTML_CHARS) return new Map<number, number>();

    const firstToken = item.value.search(/\S/);
    for (const token of item.value.matchAll(HTML_TOKEN)) {
      const [markup, closing, name] = token;
      const tag = name?.toLowerCase();
      if (!tag || !tags.has(tag)) continue;

      if (closing) {
        const opener = openByTag.get(tag)?.pop();
        if (opener?.startsFragment && opener.index < index) {
          endByStart.set(opener.index, index);
        }
      } else if (!markup.endsWith('/>')) {
        const stack = openByTag.get(tag) ?? [];
        stack.push({ index, startsFragment: token.index === firstToken });
        openByTag.set(tag, stack);
      }
    }
  }
  return endByStart;
}

export function groupMarkdownHtml(parent: MarkdownNode, markdown: string) {
  groupChildren(parent, markdown, false);
}

function groupChildren(parent: MarkdownNode, markdown: string, hasContainerPrefix: boolean) {
  if (!parent.children) return;
  const prefixed = hasContainerPrefix || parent.type === 'blockquote' || parent.type === 'listItem';
  const inline = INLINE_PARENTS.has(parent.type);
  const children = parent.children;
  const grouped: MarkdownNode[] = [];
  // 引用和列表的跨行源码含容器标记，由 mdast 值和序列化器分别处理内文与前缀。
  const matched =
    inline || parent.type === 'root'
      ? matchFragments(children, inline ? PAIRED_INLINE_TAGS : PAIRED_BLOCK_TAGS)
      : undefined;

  for (let index = 0; index < children.length; index += 1) {
    const node = children[index];
    if (!node) continue;
    if (node.type !== 'html' || typeof node.value !== 'string') {
      groupChildren(node, markdown, prefixed);
      grouped.push(node);
      continue;
    }

    const last = matched?.get(index);
    const start = node.position?.start;
    const endPosition = last === undefined ? undefined : children[last]?.position?.end;
    const end = endPosition?.offset;
    if (
      last !== undefined &&
      start?.offset !== undefined &&
      end !== undefined &&
      endPosition &&
      end - start.offset <= MAX_GROUPED_HTML_CHARS &&
      (!prefixed || start.line === endPosition.line)
    ) {
      grouped.push({
        ...node,
        value: markdown.slice(start.offset, end),
        position: { start, end: endPosition },
        lanternHtmlBlock: !inline,
      });
      index = last;
    } else {
      grouped.push({ ...node, lanternHtmlBlock: !inline });
    }
  }

  parent.children = grouped;
}
