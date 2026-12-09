import { useEffect, useRef } from 'react';

import { Button } from '../../../ui/primitives';

export function TranslationConsentDialog({
  destination,
  onConfirm,
  onClose,
}: {
  destination: string;
  onConfirm(): void;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      className="workspace-dialog translation-settings"
      aria-labelledby="translation-consent-title"
      onClose={() => {
        if (dialog.current?.returnValue === 'enable') onConfirm();
        onClose();
      }}
    >
      <h2 id="translation-consent-title">开启段落双语</h2>
      <p>
        当前文档的可翻译段落将发送至 <strong>{destination}</strong>。译文显示在段落下方。
      </p>
      <form method="dialog" className="document-decision__actions">
        <Button autoFocus type="submit" value="cancel">
          取消
        </Button>
        <Button variant="primary" type="submit" value="enable">
          开启
        </Button>
      </form>
    </dialog>
  );
}
