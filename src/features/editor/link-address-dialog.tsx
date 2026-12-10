import { useLayoutEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, TextInput, useModalDialog } from '../../ui/primitives';
import type { LinkEdit } from './surface/contracts';

import './link-address-dialog.css';

const INSET_PX = 12;
const ANCHOR_GAP_PX = 8;

export function LinkAddressDialog({ edit, onClose }: { edit: LinkEdit; onClose(): void }) {
  const { t } = useTranslation();
  const modal = useModalDialog(edit);
  const { ref } = modal;
  const [address, setAddress] = useState(edit.address);
  const [error, setError] = useState<'invalid' | 'stale' | null>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const place = () => {
      const { width, height } = dialog.getBoundingClientRect();
      const { left, top, bottom } = edit.anchor;
      const below = bottom + ANCHOR_GAP_PX;
      const preferredTop =
        below + height <= window.innerHeight - INSET_PX ? below : top - height - ANCHOR_GAP_PX;
      dialog.style.left = `${Math.max(INSET_PX, Math.min(left, window.innerWidth - width - INSET_PX))}px`;
      dialog.style.top = `${Math.max(INSET_PX, Math.min(preferredTop, window.innerHeight - height - INSET_PX))}px`;
    };
    const observer = new ResizeObserver(place);
    observer.observe(dialog);
    window.addEventListener('resize', place);
    place();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [ref, edit.anchor]);

  function submit(event: FormEvent<HTMLFormElement>) {
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    if (action === 'cancel') return;
    if (ref.current?.dataset.closing) {
      event.preventDefault();
      return;
    }
    const result = edit.apply(address);
    if (result === 'applied') return;
    event.preventDefault();
    event.stopPropagation();
    setError(result);
  }

  return (
    <dialog
      {...modal}
      className="workspace-dialog link-address-dialog"
      aria-label={t('editor.editLink')}
      onClose={() => {
        edit.restoreFocus();
        onClose();
      }}
    >
      <form method="dialog" onSubmit={submit}>
        {edit.label && (
          <div className="link-address-dialog__text">
            <span>{t('editor.linkText')}</span>
            <p>{edit.label}</p>
          </div>
        )}
        <label>
          {t('editor.linkAddress')}
          <TextInput
            autoFocus
            autoCapitalize="off"
            spellCheck={false}
            value={address}
            aria-invalid={error === 'invalid' || undefined}
            aria-describedby={error ? 'link-address-error' : undefined}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => {
              setAddress(event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
                event.stopPropagation();
              }
            }}
          />
        </label>
        {error && (
          <p id="link-address-error" role="alert">
            {t(error === 'invalid' ? 'editor.invalidLinkAddress' : 'editor.staleLink')}
          </p>
        )}
        <div className="link-address-dialog__actions">
          <Button type="submit" value="apply" variant="primary">
            {t('editor.applyLink')}
          </Button>
          <Button type="submit" value="cancel" variant="outline">
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
