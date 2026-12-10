import { DOMSerializer, type Node as ProseNode } from '@milkdown/kit/prose/model';
import type { NodeViewConstructor } from '@milkdown/kit/prose/view';

import { COMPACT_TABLE_CELL_ATTRIBUTE, setCompactTableCell } from '../../../table/compact-cell';

function singleLineText(cell: ProseNode) {
  const paragraph = cell.firstChild;
  if (cell.childCount !== 1 || !paragraph?.isTextblock) return null;
  for (let index = 0; index < paragraph.childCount; index += 1) {
    if (!paragraph.child(index).isText) return null;
  }
  return paragraph.textContent;
}

export const adaptiveTableCellView: NodeViewConstructor = (node, view) => {
  const render = node.type.spec.toDOM;
  if (!render) throw new Error('table-cell-renderer-missing');
  const { dom, contentDOM } = DOMSerializer.renderSpec(view.dom.ownerDocument, render(node));
  if (!(dom instanceof HTMLTableCellElement)) throw new Error('invalid-table-cell-view');

  setCompactTableCell(dom, singleLineText(node));
  return {
    dom,
    contentDOM,
    update(current) {
      if (!node.sameMarkup(current)) return false;
      node = current;
      setCompactTableCell(dom, singleLineText(current));
      return true;
    },
    ignoreMutation: (change) =>
      change.type === 'attributes' &&
      change.target === dom &&
      change.attributeName === COMPACT_TABLE_CELL_ATTRIBUTE,
  };
};
