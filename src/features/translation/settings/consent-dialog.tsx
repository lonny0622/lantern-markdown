import { useTranslation } from 'react-i18next';
import { useRef } from 'react';

import { Button, useModalDialog } from '../../../ui/primitives';

import './consent.css';

export function TranslationConsentDialog({
  title,
  wordCount,
  destination,
  model,
  language,
  onConfirm,
  onClose,
  onSettings,
}: {
  title: string;
  wordCount: number;
  destination: string;
  model: string;
  language: string;
  onConfirm(rememberForSession: boolean): void;
  onClose(): void;
  onSettings(): void;
}) {
  const { t, i18n } = useTranslation();
  const modal = useModalDialog(true);
  const remember = useRef<HTMLInputElement>(null);
  return (
    <dialog
      {...modal}
      className="workspace-dialog translation-consent"
      aria-labelledby="translation-consent-title"
      onClose={(event) => {
        const choice = event.currentTarget.returnValue;
        if (choice === 'enable') onConfirm(remember.current?.checked ?? false);
        onClose();
        if (choice === 'settings') onSettings();
      }}
    >
      <h2 id="translation-consent-title">{t('translation.consentTitle')}</h2>
      <p>
        {wordCount > 0
          ? t('translation.consentCount', {
              title,
              words: wordCount.toLocaleString(i18n.resolvedLanguage),
            })
          : t('translation.consentText', { title })}
      </p>
      <dl className="translation-consent__destination">
        <dt>{t('translation.service')}</dt>
        <dd>{destination}</dd>
        <dt>{t('translation.model')}</dt>
        <dd>{model}</dd>
        <dt>{t('translation.targetLanguage')}</dt>
        <dd>{language}</dd>
      </dl>
      <p className="translation-consent__note">{t('translation.consentNote')}</p>
      <form method="dialog" className="translation-consent__form">
        <label className="translation-consent__remember">
          <input ref={remember} type="checkbox" />
          {t('translation.rememberConsent')}
        </label>
        <div className="translation-consent__actions">
          <Button className="translation-consent__settings" type="submit" value="settings">
            {t('translation.changeSettings')}
          </Button>
          <div className="translation-consent__decision">
            <Button autoFocus variant="outline" type="submit" value="cancel">
              {t('common.cancel')}
            </Button>
            <Button variant="primary" type="submit" value="enable">
              {t('translation.translateDocument')}
            </Button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
