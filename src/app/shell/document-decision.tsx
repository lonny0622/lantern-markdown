import { useEffect, useRef } from 'react';

import { Button } from '../../ui/primitives';

import type { DocumentDecision } from '../commands/use-document-actions';

interface DocumentDecisionProps {
  decision: DocumentDecision | null;
  onClose(confirmed: boolean): void;
}

export function DocumentDecisionDialog({ decision, onClose }: DocumentDecisionProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!decision || !element || element.open) return;
    element.returnValue = '';
    element.showModal();
  }, [decision]);

  const title =
    decision?.type === 'discard'
      ? '放弃未保存的修改？'
      : decision?.type === 'review'
        ? '核对保存版本'
        : '取回 Markdown 源码';
  return (
    <dialog
      ref={dialog}
      className="workspace-dialog document-decision"
      aria-labelledby="document-decision-title"
      onClose={() => onClose(dialog.current?.returnValue === 'confirm')}
    >
      <h2 id="document-decision-title">{title}</h2>
      {decision?.type === 'discard' && (
        <p>
          {decision.recovered
            ? '当前修改来自恢复的草稿。选定新文件时会放弃这份草稿，可先取消并复制需要的内容。'
            : '选定新文件后会放弃当前未保存的修改。'}
        </p>
      )}
      {decision && decision.type !== 'discard' && (
        <>
          <p>
            {decision.type === 'review'
              ? '转换可能影响本次编辑范围之外的 Markdown 格式。请核对后再保存。'
              : '当前内容无法可靠转换，仍保留在编辑器中。可从这里复制源码以便核对。'}
          </p>
          <div className="document-decision__sources">
            {decision.original !== null && (
              <label>
                最近保存的源码
                <textarea readOnly value={decision.original} />
              </label>
            )}
            <label>
              {decision.type === 'review' ? '待保存源码' : '转换出的源码'}
              <textarea readOnly value={decision.candidate} />
            </label>
          </div>
        </>
      )}
      <form method="dialog" className="document-decision__actions">
        <Button type="submit" value="cancel">
          {decision?.type === 'recover-source' ? '返回编辑' : '取消'}
        </Button>
        {decision && decision.type !== 'recover-source' && (
          <Button type="submit" value="confirm" variant="primary">
            {decision.type === 'discard' ? '继续打开' : '保存此版本'}
          </Button>
        )}
      </form>
    </dialog>
  );
}
