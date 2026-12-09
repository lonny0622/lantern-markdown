import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { NodeSelection, Selection } from '@milkdown/kit/prose/state';
import type { NodeViewConstructor } from '@milkdown/kit/prose/view';

import { createPreview } from '../../../preview/mount';

const NAMED_ANCHOR = /^\s*<a\s+(?:id|name)\s*=\s*(["'])([^\s<>"']+)\1\s*>\s*(?:<\/a\s*>)?\s*$/i;

export function codeBlockView(isComposing: () => boolean): NodeViewConstructor {
  return (node, view, getPos) => {
    const dom = document.createElement('div');
    dom.className = 'editor-code-block';
    const header = document.createElement('div');
    header.className = 'editor-code-block__header';
    header.contentEditable = 'false';
    const label = document.createElement('span');
    const toggle = document.createElement('button');
    toggle.className = 'button';
    toggle.type = 'button';
    header.append(label, toggle);
    const pre = document.createElement('pre');
    const code = document.createElement('code');
    pre.append(code);
    const figure = document.createElement('div');
    figure.className = 'preview-surface editor-code-block__diagram';
    figure.contentEditable = 'false';
    dom.append(header, figure, pre);
    const preview = createPreview(figure, {
      kind: 'mermaid',
      isComposing: () => isComposing() || view.composing,
    });
    let current = node;
    let showSource = false;

    function update(next: ProseNode) {
      current = next;
      const language = String(next.attrs.language ?? '');
      const diagram = language.trim().toLowerCase() === 'mermaid';
      label.textContent = language || '纯文本';
      pre.dataset.language = language;
      toggle.hidden = !diagram;
      toggle.textContent = showSource ? '收起源码' : '查看源码';
      toggle.setAttribute('aria-expanded', String(diagram && showSource));
      figure.hidden = !diagram;
      pre.hidden = diagram && !showSource;
      preview.update(diagram ? next.textContent : '', diagram);
    }

    toggle.addEventListener('click', () => {
      if (view.composing || isComposing()) return;
      showSource = !showSource;
      if (!showSource) {
        const from = getPos();
        const { doc, selection } = view.state;
        if (from !== undefined && selection.from > from && selection.to < from + current.nodeSize) {
          const next =
            Selection.findFrom(doc.resolve(from + current.nodeSize), 1, true) ??
            Selection.findFrom(doc.resolve(from), -1, true) ??
            NodeSelection.create(doc, from);
          view.dispatch(view.state.tr.setSelection(next).setMeta('addToHistory', false));
        }
      }
      update(current);
    });
    update(node);
    return {
      dom,
      contentDOM: code,
      update(next) {
        if (next.type !== current.type) return false;
        update(next);
        return true;
      },
      stopEvent: (event) => event.target instanceof Node && !code.contains(event.target),
      ignoreMutation: (change) => change.type !== 'selection' && !code.contains(change.target),
      destroy: preview.destroy,
    };
  };
}

export function htmlView(inline: boolean, isComposing: () => boolean): NodeViewConstructor {
  return (node, view) => {
    const dom = document.createElement(inline ? 'span' : 'div');
    dom.className = inline ? 'editor-html-inline' : 'editor-html-block';
    dom.contentEditable = 'false';
    const output = document.createElement(inline ? 'span' : 'div');
    if (!inline) output.className = 'preview-surface';
    dom.append(output);
    const source = document.createElement('pre');

    if (!inline) {
      const details = document.createElement('details');
      details.className = 'editor-html-block__source';
      const summary = document.createElement('summary');
      summary.textContent = '查看 HTML 源码';
      details.append(summary, source);
      dom.append(details);
    }
    const preview = createPreview(output, {
      kind: 'html',
      inline,
      isComposing: () => isComposing() || view.composing,
    });

    function update(next: ProseNode) {
      const text = String(next.attrs.value ?? '');
      const anchor = NAMED_ANCHOR.exec(text)?.[2];
      if (anchor) dom.dataset.documentAnchor = anchor;
      else delete dom.dataset.documentAnchor;
      if (!inline) source.textContent = text;
      preview.update(text);
    }

    update(node);
    return {
      dom,
      update(next) {
        if (next.type !== node.type) return false;
        update(next);
        return true;
      },
      stopEvent: () => true,
      ignoreMutation: () => true,
      destroy: preview.destroy,
    };
  };
}
