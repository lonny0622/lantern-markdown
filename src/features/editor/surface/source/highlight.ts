import { syntaxTree } from '@codemirror/language';
import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view';

import { scheduleHighlight } from '../../highlight/schedule';
import type { CodeRegion } from '../../highlight/tokens';

const updateHighlight = StateEffect.define<ReturnType<typeof Decoration.set>>();

const decorations = StateField.define({
  create: () => Decoration.none,
  update(current, transaction) {
    const update = transaction.effects.find((effect) => effect.is(updateHighlight));
    return update ? update.value : current.map(transaction.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

const trackCode = ViewPlugin.define((view) => {
  const highlight = scheduleHighlight(
    () => {
      const regions: CodeRegion[] = [];
      syntaxTree(view.state).iterate({
        enter(node) {
          if (node.name !== 'FencedCode') return;
          const info = node.node.getChild('CodeInfo');
          const body = node.node.getChildren('CodeText');
          const first = body[0];
          const last = body.at(-1);
          if (info && first && last)
            regions.push({
              from: first.from,
              language: view.state.sliceDoc(info.from, info.to),
              text: view.state.sliceDoc(first.from, last.to),
            });
          return false;
        },
      });
      return regions;
    },
    () => view.composing || view.compositionStarted,
    (tokens) =>
      view.dispatch({
        effects: updateHighlight.of(
          Decoration.set(
            tokens.map(({ from, to, className }) =>
              Decoration.mark({ class: className }).range(from, to),
            ),
            true,
          ),
        ),
      }),
  );
  highlight.schedule();
  return {
    update(update) {
      if (update.docChanged || syntaxTree(update.startState) !== syntaxTree(update.state))
        highlight.schedule();
    },
    destroy: highlight.destroy,
  };
});

export const sourceCodeHighlight = [decorations, trackCode];
