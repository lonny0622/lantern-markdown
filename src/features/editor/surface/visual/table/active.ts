import { Plugin } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view';
import { $prose } from '@milkdown/kit/utils';

export const activeTable = $prose(
  () =>
    new Plugin({
      props: {
        decorations(state) {
          const { $head } = state.selection;
          for (let depth = $head.depth; depth > 0; depth -= 1) {
            const node = $head.node(depth);
            if (node.type.spec.tableRole !== 'table') continue;
            const from = $head.before(depth);
            return DecorationSet.create(state.doc, [
              Decoration.node(from, from + node.nodeSize, { class: 'editor-table--active' }),
            ]);
          }
          return DecorationSet.empty;
        },
      },
    }),
);
