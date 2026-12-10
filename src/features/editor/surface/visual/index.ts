import { i18n } from '../../../../i18n';
import {
  Editor,
  commandsCtx,
  defaultValueCtx,
  editorViewCtx,
  editorViewOptionsCtx,
  markdownSourceKey,
  preserveSourceCtx,
  rootCtx,
  sourceParserCtx,
} from '@milkdown/kit/core';
import { history, redoCommand, undoCommand } from '@milkdown/kit/plugin/history';
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener';
import { commonmark, htmlSchema, remarkHtmlTransformer } from '@milkdown/kit/preset/commonmark';
import { gfm, insertTableCommand } from '@milkdown/kit/preset/gfm';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { Selection, type EditorState } from '@milkdown/kit/prose/state';
import { EditorView } from '@milkdown/kit/prose/view';
import { getMarkdown } from '@milkdown/kit/utils';

import type { EditorHeading } from '../../outline/entries';
import type { EditorInstance, EditorSnapshot, OnEdit } from '../contracts';
import { trackCommittedEdits } from '../edit-tracker';
import { shouldOpenAsSource, splitMarkdown } from '../markdown-text';
import { keepBlockSpacing, keepsUntouchedSource, patchParagraphs } from './markdown-source';
import { beginLinkEdit } from './link';
import { captureVisualRecovery, restoreVisualRecovery } from './recovery';
import { blockHtml, groupedHtml, inlineHtml } from './blocks/html-schema';
import { visualCodeHighlight } from './blocks/highlight';
import { codeBlockView, htmlView } from './blocks/views';
import { activeTable } from './table/active';
import { adaptiveTableCellView } from './table/cell-view';
import { editableTableView } from './table/view';
import {
  paragraphTranslationPlugin,
  readTranslationParagraphs,
  setParagraphTranslations,
} from './translation';

import './blocks/blocks.css';
import './table/table.css';

import '@milkdown/kit/prose/view/style/prosemirror.css';
import '@milkdown/kit/prose/tables/style/tables.css';

function equivalentMarkdown(parsed: ProseNode, editable: ProseNode): boolean {
  if (parsed.eq(editable)) return true;
  if (parsed.type !== editable.type || parsed.isText || parsed.childCount !== editable.childCount) {
    return false;
  }

  // Milkdown 在视图中为标题生成锚点 ID，Markdown 只保存标题级别与内容。
  const comparable =
    parsed.type.name === 'heading'
      ? editable.type.create(
          { ...editable.attrs, id: parsed.attrs.id },
          editable.content,
          editable.marks,
        )
      : editable;
  if (!parsed.sameMarkup(comparable)) return false;
  for (let index = 0; index < parsed.childCount; index += 1) {
    if (!equivalentMarkdown(parsed.child(index), comparable.child(index))) return false;
  }
  return true;
}

export async function createVisualEditor(
  root: HTMLElement,
  initial: EditorSnapshot,
  onEdit: OnEdit,
  copyText: (text: string) => Promise<void>,
): Promise<EditorInstance> {
  const { bom, body, lineSeparator } = splitMarkdown(initial.markdown);
  let compositionBaseline: EditorState | undefined;
  const isComposing = () => compositionBaseline !== undefined;
  const visualAttributes = () => ({
    'aria-label': i18n.t('editor.markdownFormatted'),
    spellcheck: 'false',
  });
  const edits: { tracker?: ReturnType<typeof trackCommittedEdits<ProseNode>> } = {};
  const editor = Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root);
      ctx.set(defaultValueCtx, body);
      ctx.set(preserveSourceCtx, true);
      ctx.update(editorViewOptionsCtx, (options) => ({
        ...options,
        attributes: visualAttributes(),
        nodeViews: {
          ...options.nodeViews,
          code_block: codeBlockView(isComposing, copyText),
          html: htmlView(true, isComposing),
          html_block: htmlView(false, isComposing),
          table: editableTableView(ctx),
          table_cell: adaptiveTableCellView,
          table_header: adaptiveTableCellView,
        },
        handleClick: (_view, _position, event) => {
          if (!(event.target instanceof Element) || !event.target.closest('a[href]')) return false;
          event.preventDefault();
          return true;
        },
      }));
      ctx.get(listenerCtx).stateUpdated((_ctx, state) => {
        edits.tracker?.update(state.doc);
      });
    })
    .use(
      commonmark.filter(
        (plugin) =>
          plugin !== htmlSchema.ctx &&
          plugin !== htmlSchema.node &&
          plugin !== remarkHtmlTransformer.options &&
          plugin !== remarkHtmlTransformer.plugin,
      ),
    )
    .use(gfm)
    .use(activeTable)
    .use(inlineHtml)
    .use(blockHtml)
    .use(groupedHtml)
    .use(visualCodeHighlight)
    .use(paragraphTranslationPlugin)
    .use(history)
    .use(listener);
  try {
    await editor.create();
  } catch (error) {
    await editor.destroy().catch(() => undefined);
    throw error;
  }
  const originalView = editor.ctx.get(editorViewCtx);
  let view = originalView;
  const viewProps = view.props;
  const baseline = view.state.doc;
  if (initial.visualRecovery) {
    try {
      restoreVisualRecovery(view, initial.visualRecovery.structure);
    } catch (error) {
      await editor.destroy().catch(() => undefined);
      throw error;
    }
  }
  const tracker = trackCommittedEdits(view.state.doc, onEdit);
  const updateLanguage = () => {
    if (!view.isDestroyed) view.setProps({ attributes: visualAttributes() });
  };
  updateLanguage();
  i18n.on('languageChanged', updateLanguage);
  edits.tracker = tracker;
  const parse = editor.ctx.get(sourceParserCtx);
  function lfOffset(markdown: string, offset: number): number {
    return lineSeparator === '\n'
      ? offset
      : markdown.slice(0, offset).replaceAll('\r\n', '\n').length;
  }

  function select(markdown: string, offset: number) {
    const blocks = markdownSourceKey.getState(view.state)?.current?.blocks;
    let modelPosition = 0;

    // 用源码块起点定位，块内标点和 Markdown 标记采用最近的可编辑位置。
    for (
      let index = 0;
      blocks && index < Math.min(blocks.length, view.state.doc.childCount);
      index += 1
    ) {
      const block = blocks[index];
      const node = view.state.doc.child(index);
      const nextBlock = blocks[index + 1];
      if (!nextBlock || offset < lfOffset(markdown, nextBlock.from)) {
        if (block) {
          const within = Math.max(0, offset - lfOffset(markdown, block.from));
          modelPosition += Math.min(within + 1, node.nodeSize - 1);
        }
        break;
      }
      modelPosition += node.nodeSize;
    }
    const position = Math.min(modelPosition, view.state.doc.content.size);
    view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(position))));
  }

  if (!initial.visualRecovery) select(body, initial.offset);

  function captureMarkdown(): EditorSnapshot {
    const { $head } = view.state.selection;
    const index = $head.index(0);
    const within = $head.depth > 0 ? $head.pos - $head.start(1) : 0;
    const original = markdownSourceKey.getState(view.state)?.current;
    if (equivalentMarkdown(baseline, view.state.doc)) {
      const block = original?.blocks?.[index];
      return {
        markdown: initial.markdown,
        offset: block ? lfOffset(body, Math.min(block.from + within, block.to)) : 0,
        safeToSave: true,
      };
    }
    const patch =
      original &&
      patchParagraphs({
        original,
        baseline,
        current: view.state.doc,
        selectedIndex: index,
        lineSeparator,
        parse,
        serializeBlock: (from, to) => editor.action(getMarkdown({ from, to })),
      });
    if (patch) {
      const { markdown, block } = patch;
      return {
        markdown: bom + markdown,
        offset: block ? lfOffset(markdown, Math.min(block.from + within, block.to)) : 0,
        safeToSave: true,
      };
    }

    let markdown = editor.action(getMarkdown());
    let current = parse(markdown);
    if (original && current.source) {
      const withOriginalSpacing = keepBlockSpacing(original, current.source);
      if (withOriginalSpacing !== markdown) {
        const preserved = parse(withOriginalSpacing);
        if (preserved.doc.eq(current.doc)) {
          markdown = withOriginalSpacing;
          current = preserved;
        }
      }
    }
    const block = current.source?.blocks?.[index];
    const normalized = markdown.replace(/\r?\n/g, lineSeparator);
    const parsed =
      normalized !== markdown && current.source ? parse(normalized).source : current.source;
    return {
      markdown: bom + normalized,
      offset: block ? lfOffset(markdown, Math.min(block.from + within, block.to)) : 0,
      safeToSave: equivalentMarkdown(current.doc, view.state.doc),
      needsFormatReview:
        !original || !parsed || !keepsUntouchedSource(original, parsed, baseline, view.state.doc),
    };
  }

  return {
    beginLinkEdit: (anchor) => (view.isDestroyed ? null : beginLinkEdit(view, anchor)),
    runHistory: (action) =>
      editor.ctx.get(commandsCtx).call(action === 'undo' ? undoCommand.key : redoCommand.key),
    capture() {
      let snapshot: EditorSnapshot;
      try {
        snapshot = captureMarkdown();
      } catch {
        snapshot = { markdown: initial.markdown, offset: initial.offset, safeToSave: false };
      }
      // 即使序列化可以往返，某些生成的标记会让普通打开进入源码模式。
      if (
        snapshot.safeToSave &&
        !snapshot.needsFormatReview &&
        !shouldOpenAsSource(snapshot.markdown)
      ) {
        return snapshot;
      }
      return {
        ...snapshot,
        visualRecovery: {
          originalMarkdown: initial.markdown,
          structure: captureVisualRecovery(view),
        },
      };
    },
    readHeadings() {
      const headings: EditorHeading[] = [];
      view.state.doc.descendants((node, position) => {
        if (node.type.name === 'heading') {
          const title = node.textContent.trim();
          if (title) headings.push({ level: Number(node.attrs.level), title, position });
        }
        return !node.isTextblock;
      });
      return headings;
    },
    headingTop(position) {
      const heading = view.nodeDOM(position);
      return heading instanceof HTMLElement ? heading.getBoundingClientRect().top : null;
    },
    anchorTop(fragment) {
      const anchor = view.dom.querySelector(`[data-document-anchor="${CSS.escape(fragment)}"]`);
      return anchor?.getBoundingClientRect().top ?? null;
    },
    selectionKey() {
      const { anchor, head } = view.state.selection;
      return `${anchor}:${head}`;
    },
    isComposing: () => view.composing,
    readTranslationParagraphs: () => readTranslationParagraphs(view.state.doc),
    setParagraphTranslations(translations) {
      if (!view.isDestroyed && !view.composing && !isComposing()) {
        setParagraphTranslations(view, translations);
      }
    },
    beginComposition() {
      compositionBaseline ??= view.state;
      tracker.beginComposition();
    },
    finishComposition() {
      const baseline = compositionBaseline;
      compositionBaseline = undefined;
      if (baseline && view.state.doc.eq(baseline.doc)) {
        // 取消选词时撤回预编辑产生的历史项，保留已有撤销和重做。
        const selection = view.state.selection.getBookmark().resolve(baseline.doc);
        view.updateState(baseline.apply(baseline.tr.setSelection(selection)));
      }
      tracker.finishComposition();
    },
    select: (offset, markdown) => select(markdown.slice(bom.length), offset),
    focus(scrollToSelection = true) {
      view.focus();
      if (scrollToSelection) view.dispatch(view.state.tr.scrollIntoView());
    },
    setViewRetained(retained) {
      if (!retained) {
        if (view.isDestroyed) return;
        // 已销毁的视图仍持有不可变 EditorState，释放 DOM 时保留文档、选区和历史。
        view.destroy();
        view.dom.replaceChildren();
      } else if (view.isDestroyed) {
        view = new EditorView(root, {
          ...viewProps,
          state: view.state,
          attributes: visualAttributes(),
        });
        view.dom.classList.add('editor');
        view.dom.setAttribute('role', 'textbox');
        editor.ctx.set(editorViewCtx, view);
      }
    },
    insertTable() {
      if (
        view.composing ||
        isComposing() ||
        !editor.ctx.get(commandsCtx).call(insertTableCommand.key)
      )
        return false;
      view.focus();
      return true;
    },
    destroy: async () => {
      i18n.off('languageChanged', updateLanguage);
      if (view !== originalView) {
        view.destroy();
        view.dom.replaceChildren();
      }
      await editor.destroy();
    },
  };
}
