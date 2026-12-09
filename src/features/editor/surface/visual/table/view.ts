import { commandsCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import { addColAfterCommand, addRowAfterCommand, setAlignCommand } from '@milkdown/kit/preset/gfm';
import { Selection } from '@milkdown/kit/prose/state';
import {
  TableMap,
  TableView,
  deleteColumn,
  deleteRow,
  deleteTable,
  isInTable,
  selectedRect,
} from '@milkdown/kit/prose/tables';
import type { NodeViewConstructor } from '@milkdown/kit/prose/view';

const MIN_CELL_WIDTH_PX = 72;

export function editableTableView(ctx: Ctx): NodeViewConstructor {
  return (node, view, getPos) => {
    const table = new TableView(node, MIN_CELL_WIDTH_PX);
    const dom = document.createElement('div');
    dom.className = 'editor-table';
    const tools = document.createElement('details');
    tools.className = 'editor-table__tools';
    tools.contentEditable = 'false';
    const summary = document.createElement('summary');
    summary.className = 'button button--plain';
    summary.textContent = '⋯';
    summary.setAttribute('aria-label', '表格操作');
    summary.title = '表格操作';
    const row = document.createElement('div');
    row.className = 'editor-table__commands';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', '行列和对齐');
    tools.append(summary, row);
    dom.append(tools, table.dom);
    const commands = ctx.get(commandsCtx);

    function selectCell() {
      const pos = getPos();
      if (pos === undefined || view.composing) return false;
      const end = pos + table.node.nodeSize;
      if (view.state.selection.from > pos && view.state.selection.to < end) return true;
      const selection = Selection.findFrom(view.state.doc.resolve(pos + 1), 1, true);
      if (!selection || selection.from >= end) return false;
      view.dispatch(view.state.tr.setSelection(selection));
      return true;
    }

    function addAction(label: string, run: () => void) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button';
      button.textContent = label;
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => {
        if (!selectCell()) return;
        run();
        tools.open = false;
        view.focus();
      });
      row.append(button);
    }

    tools.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !tools.open) return;
      event.preventDefault();
      tools.open = false;
      summary.focus();
    });

    addAction('在下方插入行', () => {
      commands.call(addRowAfterCommand.key);
    });
    addAction('在右侧插入列', () => {
      commands.call(addColAfterCommand.key);
    });
    addAction('删除行', () => {
      if (!isInTable(view.state)) return;
      const { top, bottom, map } = selectedRect(view.state);
      // 多格选区的锚点可能在数据行，而选区仍覆盖表头或所有数据行。
      if (top > 0 && bottom - top < map.height - 1) deleteRow(view.state, view.dispatch);
    });
    addAction('删除列', () => {
      if (TableMap.get(table.node).width > 1) deleteColumn(view.state, view.dispatch);
    });
    addAction('左对齐', () => {
      commands.call(setAlignCommand.key, 'left');
    });
    addAction('居中对齐', () => {
      commands.call(setAlignCommand.key, 'center');
    });
    addAction('右对齐', () => {
      commands.call(setAlignCommand.key, 'right');
    });
    addAction('删除表格', () => {
      deleteTable(view.state, view.dispatch);
    });

    return {
      dom,
      contentDOM: table.contentDOM,
      update: (current) => table.update(current),
      stopEvent: (event) => event.target instanceof Node && tools.contains(event.target),
      ignoreMutation: (change) =>
        (change.type !== 'selection' && tools.contains(change.target)) ||
        table.ignoreMutation(change),
    };
  };
}
