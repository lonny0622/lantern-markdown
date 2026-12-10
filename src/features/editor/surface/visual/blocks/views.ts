import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { NodeSelection, Selection } from '@milkdown/kit/prose/state';
import type { NodeViewConstructor } from '@milkdown/kit/prose/view';

import { labelEditorElement } from '../../../localization';
import { createPreview } from '../../../preview/mount';
import { createCodeCopyButton } from './copy';

const NAMED_ANCHOR = /^\s*<a\s+(?:id|name)\s*=\s*(["'])([^\s<>"']+)\1\s*>\s*(?:<\/a\s*>)?\s*$/i;

export function codeBlockView(
  isComposing: () => boolean,
  copyText: (text: string) => Promise<void>,
): NodeViewConstructor {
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
    let current = node;
    const copy = createCodeCopyButton(() =>
      view.composing || isComposing() ? undefined : copyText(current.textContent),
    );
    const controls = document.createElement('span');
    controls.className = 'editor-code-block__controls';
    controls.append(copy.status, toggle, copy.button);
    header.append(label, controls);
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
    let showSource = false;
    let previousLanguage: string | undefined;

    function update(next: ProseNode) {
      current = next;
      const language = String(next.attrs.language ?? '');
      const diagram = language.trim().toLowerCase() === 'mermaid';
      if (language !== previousLanguage) {
        labelEditorElement(label, language ? null : 'editor.plainText');
        if (language) label.textContent = language;
        previousLanguage = language;
      }
      pre.dataset.language = language;
      toggle.hidden = !diagram;
      labelEditorElement(toggle, showSource ? 'editor.hideSource' : 'editor.showSource');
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
      destroy() {
        copy.destroy();
        preview.destroy();
      },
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
      const header = document.createElement('div');
      header.className = 'editor-html-block__header';
      labelEditorElement(header, 'editor.htmlPreview');
      dom.prepend(header);
      const details = document.createElement('details');
      details.className = 'editor-html-block__source';
      const summary = document.createElement('summary');
      labelEditorElement(summary, 'editor.showHtmlSource');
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
