import { Node } from '@milkdown/kit/prose/model';
import { TextSelection } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';

import type { VisualRecovery } from '../../../../platform/contract';

const VISUAL_SCHEMA_VERSION = 1;

export function captureVisualRecovery(view: EditorView): VisualRecovery {
  const { doc, selection } = view.state;
  return {
    editorSchemaVersion: VISUAL_SCHEMA_VERSION,
    documentJson: JSON.stringify(doc.toJSON()),
    anchor: selection.anchor,
    head: selection.head,
  };
}

export function restoreVisualRecovery(view: EditorView, recovery: VisualRecovery) {
  if (recovery.editorSchemaVersion !== VISUAL_SCHEMA_VERSION) {
    throw new Error('unsupported-visual-recovery');
  }
  const doc = Node.fromJSON(view.state.schema, JSON.parse(recovery.documentJson));
  if (doc.type !== view.state.schema.topNodeType) throw new Error('invalid-visual-recovery');
  doc.check();

  const transaction = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content);
  const anchor = transaction.doc.resolve(Math.min(recovery.anchor, doc.content.size));
  const head = transaction.doc.resolve(Math.min(recovery.head, doc.content.size));
  transaction.setSelection(TextSelection.between(anchor, head));
  // 恢复发生在编辑订阅建立之前，也不占用用户重开后的第一条撤销。
  view.dispatch(transaction.setMeta('addToHistory', false));
}
