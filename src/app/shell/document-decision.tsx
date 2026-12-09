import { useEffect, useRef } from 'react';

import { Button } from '../../ui/primitives';
import type { DecisionResult, DocumentDecision } from '../commands/use-document-actions';

interface DocumentDecisionProps {
  decision: DocumentDecision | null;
  canSaveTab: boolean;
  onClose(result: DecisionResult): void;
}

const TITLES = {
  'close-tab': '保存修改后关闭？',
  'close-workspace': '仍要关闭工作区？',
  'disk-conflict': '核对磁盘版本',
  replace: '替换现有文件？',
  review: '核对保存版本',
  'recover-source': '取回 Markdown 源码',
};

function decisionResult(value: string | undefined): DecisionResult {
  if (value === 'confirm' || value === 'discard' || value === 'save') return value;
  return 'cancel';
}

export function DocumentDecisionDialog({ decision, canSaveTab, onClose }: DocumentDecisionProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!decision || !element || element.open) return;
    element.returnValue = '';
    element.showModal();
  }, [decision]);

  const disk = decision?.type === 'disk-conflict' || decision?.type === 'replace';
  const review = decision?.type === 'review' || decision?.type === 'recover-source' || disk;
  return (
    <dialog
      ref={dialog}
      className="workspace-dialog document-decision"
      aria-labelledby="document-decision-title"
      onClose={() => onClose(decisionResult(dialog.current?.returnValue))}
    >
      <h2 id="document-decision-title">{decision ? TITLES[decision.type] : ''}</h2>
      {decision?.type === 'close-tab' && <p>「{decision.title}」有未保存的修改。</p>}
      {decision?.type === 'close-workspace' && (
        <p>有修改尚未写入恢复点。继续关闭可能丢失这些修改。</p>
      )}
      {review && (
        <>
          <p>
            {decision.type === 'review'
              ? '转换可能影响本次编辑范围之外的 Markdown 格式。请核对后再保存。'
              : decision.type === 'disk-conflict'
                ? '重新载入会替换此标签的本地修改。需要保留修改时可取消并另存为。'
                : decision.type === 'replace'
                  ? `请核对要替换的文件：${decision.file.displayPath}`
                  : '当前内容无法可靠转换，仍保留在编辑器中。可复制源码以便核对。'}
          </p>
          <div className="document-decision__sources">
            {(disk || decision.original !== null) && (
              <label>
                {disk ? '磁盘上的源码' : '最近保存的源码'}
                <textarea
                  readOnly
                  value={disk ? decision.file.markdown : (decision.original ?? '')}
                />
              </label>
            )}
            <label>
              {decision.type === 'recover-source' ? '转换出的源码' : '当前修改'}
              <textarea readOnly value={decision.candidate} />
            </label>
          </div>
        </>
      )}
      <form method="dialog" className="document-decision__actions">
        <Button type="submit" value="cancel">
          {decision?.type === 'recover-source' ? '返回编辑' : '取消'}
        </Button>
        {decision?.type === 'close-tab' && (
          <>
            <Button type="submit" value="discard">
              不保存
            </Button>
            <Button type="submit" value="save" variant="primary" disabled={!canSaveTab}>
              保存
            </Button>
          </>
        )}
        {decision?.type === 'review' && (
          <Button type="submit" value="confirm" variant="primary">
            保存此版本
          </Button>
        )}
        {decision?.type === 'disk-conflict' && (
          <Button type="submit" value="confirm">
            重新载入磁盘版本
          </Button>
        )}
        {decision?.type === 'replace' && (
          <Button type="submit" value="confirm">
            替换文件
          </Button>
        )}
        {decision?.type === 'close-workspace' && (
          <Button type="submit" value="confirm">
            仍要关闭
          </Button>
        )}
      </form>
    </dialog>
  );
}
