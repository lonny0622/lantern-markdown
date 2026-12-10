import { useTranslation } from 'react-i18next';
import { displayDocumentTitle } from '../../features/documents';
import { Button, useModalDialog } from '../../ui/primitives';
import type { DecisionResult, DocumentDecision } from '../commands/use-document-actions';

interface DocumentDecisionProps {
  decision: DocumentDecision | null;
  canSaveTab: boolean;
  onClose(result: DecisionResult): void;
}

const TITLES = {
  'close-tab': 'documents.closeTabPrompt',
  'close-workspace': 'documents.closeWorkspacePrompt',
  'disk-conflict': 'documents.reviewDisk',
  replace: 'documents.replacePrompt',
  review: 'documents.reviewSave',
  'recover-source': 'documents.recoverSource',
} as const;

function decisionResult(value: string | undefined): DecisionResult {
  if (value === 'confirm' || value === 'discard' || value === 'save') return value;
  return 'cancel';
}

export function DocumentDecisionDialog({ decision, canSaveTab, onClose }: DocumentDecisionProps) {
  const { t } = useTranslation();
  const modal = useModalDialog(decision);

  const disk = decision?.type === 'disk-conflict' || decision?.type === 'replace';
  const review = decision?.type === 'review' || decision?.type === 'recover-source' || disk;
  return (
    <dialog
      {...modal}
      className="workspace-dialog document-decision"
      data-decision={decision?.type}
      aria-labelledby="document-decision-title"
      onClose={(event) => onClose(decisionResult(event.currentTarget.returnValue))}
    >
      <h2 id="document-decision-title">{decision ? t(TITLES[decision.type]) : ''}</h2>
      {decision?.type === 'close-tab' && (
        <p>{t('documents.unsavedChanges', { title: displayDocumentTitle(decision, t) })}</p>
      )}
      {decision?.type === 'close-workspace' && <p>{t('documents.closeWorkspaceWarning')}</p>}
      {review && (
        <>
          <p>
            {decision.type === 'review'
              ? t('documents.conversionReview')
              : decision.type === 'disk-conflict'
                ? t('documents.reloadWarning')
                : decision.type === 'replace'
                  ? t('documents.replacePath', { path: decision.file.displayPath })
                  : t('documents.conversionRecovery')}
          </p>
          <div className="document-decision__sources">
            {(disk || decision.original !== null) && (
              <label>
                {disk ? t('documents.diskSource') : t('documents.savedSource')}
                <textarea
                  readOnly
                  value={disk ? decision.file.markdown : (decision.original ?? '')}
                />
              </label>
            )}
            <label>
              {decision.type === 'recover-source'
                ? t('documents.convertedSource')
                : t('documents.currentEdits')}
              <textarea readOnly value={decision.candidate} />
            </label>
          </div>
        </>
      )}
      <form method="dialog" className="document-decision__actions">
        <Button variant="outline" autoFocus type="submit" value="cancel">
          {decision?.type === 'recover-source' ? t('documents.backToEditing') : t('common.cancel')}
        </Button>
        {decision?.type === 'close-tab' && (
          <Button
            className="document-decision__discard"
            variant="outline"
            type="submit"
            value="discard"
          >
            {t('documents.discard')}
          </Button>
        )}
        {decision?.type === 'close-tab' && (
          <Button type="submit" value="save" variant="primary" disabled={!canSaveTab}>
            {t('common.save')}
          </Button>
        )}
        {decision?.type === 'review' && (
          <Button type="submit" value="confirm" variant="primary">
            {t('documents.saveVersion')}
          </Button>
        )}
        {decision?.type === 'disk-conflict' && (
          <Button type="submit" value="confirm">
            {t('documents.reloadDisk')}
          </Button>
        )}
        {decision?.type === 'replace' && (
          <Button type="submit" value="confirm">
            {t('documents.replaceFile')}
          </Button>
        )}
        {decision?.type === 'close-workspace' && (
          <Button type="submit" value="confirm">
            {t('documents.closeAnyway')}
          </Button>
        )}
      </form>
    </dialog>
  );
}
