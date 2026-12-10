import { closeHistory } from '@milkdown/kit/prose/history';
import type { Mark, Node as ProseNode } from '@milkdown/kit/prose/model';
import type { EditorView } from '@milkdown/kit/prose/view';

import type { LinkEdit } from '../contracts';

const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:', 'ftp:']);

function normalizeAddress(address: string) {
  const value = address.trim();
  if (!value || /[\r\n\t]/.test(value)) return null;
  try {
    return LINK_PROTOCOLS.has(new URL(value, 'https://localhost/').protocol) ? value : null;
  } catch {
    return null;
  }
}

export function beginLinkEdit(view: EditorView, anchor?: HTMLAnchorElement): LinkEdit | null {
  const { doc, selection, schema } = view.state;
  const linkType = schema.marks.link;
  if (!linkType || (anchor && !view.dom.contains(anchor))) return null;
  const position = anchor ? doc.resolve(view.posAtDOM(anchor, 0)) : selection.$from;
  if (!position.parent.inlineContent) return null;

  const next = position.parent.childAfter(position.parentOffset);
  const child =
    anchor || (next.node && linkType.isInSet(next.node.marks))
      ? next
      : position.parent.childBefore(position.parentOffset);
  const mark = child.node && linkType.isInSet(child.node.marks);
  if (!mark) return null;

  const range = linkRange(position.parent, position.start(), child.index, child.offset, mark);
  if (!anchor && (selection.from < range.from || selection.to > range.to)) return null;

  function isCurrent() {
    return !view.isDestroyed && view.dom.isConnected && !view.dom.closest('[hidden], [inert]');
  }

  return {
    address: mark.attrs.href as string,
    label: doc.textBetween(range.from, range.to),
    anchor: anchor?.getBoundingClientRect() ?? view.coordsAtPos(range.from),
    apply(address) {
      const value = normalizeAddress(address);
      if (!value) return 'invalid';
      if (!isCurrent() || view.state.doc !== doc || view.composing) return 'stale';
      if (value === mark.attrs.href) return 'applied';

      // 粗体等标记可拆分同一链接。只替换链接标记，并把这次修改单独计入撤销。
      const transaction = closeHistory(view.state.tr)
        .removeMark(range.from, range.to, mark)
        .addMark(range.from, range.to, linkType.create({ ...mark.attrs, href: value }));
      view.dispatch(transaction);
      return 'applied';
    },
    restoreFocus() {
      if (isCurrent()) view.focus();
    },
  };
}

function linkRange(parent: ProseNode, start: number, index: number, offset: number, mark: Mark) {
  let from = start + offset;
  let to = from + parent.child(index).nodeSize;
  for (let previous = index - 1; previous >= 0; previous--) {
    const node = parent.child(previous);
    if (!mark.isInSet(node.marks)) break;
    from -= node.nodeSize;
  }
  for (let next = index + 1; next < parent.childCount; next++) {
    const node = parent.child(next);
    if (!mark.isInSet(node.marks)) break;
    to += node.nodeSize;
  }
  return { from, to };
}
