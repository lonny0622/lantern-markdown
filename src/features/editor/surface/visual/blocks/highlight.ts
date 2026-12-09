import { Plugin, PluginKey } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view';
import { $prose } from '@milkdown/kit/utils';

import { scheduleHighlight } from '../../../highlight/schedule';
import type { CodeRegion } from '../../../highlight/tokens';

const highlightKey = new PluginKey<DecorationSet>('lanternCodeHighlight');

export const visualCodeHighlight = $prose(
  () =>
    new Plugin({
      key: highlightKey,
      state: {
        init: () => DecorationSet.empty,
        apply(transaction, previous) {
          return (
            transaction.getMeta(highlightKey) ?? previous.map(transaction.mapping, transaction.doc)
          );
        },
      },
      props: {
        decorations: (state) => highlightKey.getState(state),
      },
      view(view) {
        const highlight = scheduleHighlight(
          () => {
            const regions: CodeRegion[] = [];
            view.state.doc.descendants((node, position) => {
              if (node.type.name === 'code_block') {
                regions.push({
                  from: position + 1,
                  language: String(node.attrs.language ?? ''),
                  text: node.textContent,
                });
              }
              return !node.isTextblock;
            });
            return regions;
          },
          () => view.composing,
          (tokens) => {
            const decorations = DecorationSet.create(
              view.state.doc,
              tokens.map(({ from, to, className }) =>
                Decoration.inline(from, to, { class: className }),
              ),
            );
            view.dispatch(
              view.state.tr.setMeta(highlightKey, decorations).setMeta('addToHistory', false),
            );
          },
        );
        highlight.schedule();
        return {
          update(next, previous) {
            if (next.state.doc !== previous.doc) highlight.schedule();
          },
          destroy: highlight.destroy,
        };
      },
    }),
);
