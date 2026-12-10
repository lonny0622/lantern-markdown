import { useTranslation } from 'react-i18next';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

import { Button, Icon } from '../../../ui/primitives';
import type { TranslationSnapshot } from './queue';

import './status.css';

interface StatusProps {
  status: TranslationSnapshot;
}

export function TranslationProgress({
  status,
  disabled,
  onStop,
  onRetry,
}: StatusProps & {
  disabled: boolean;
  onStop(): void;
  onRetry(): void;
}) {
  const { t } = useTranslation();
  const translated = status.translations.length;
  const failed = status.failedParagraphs.length;
  const total = translated + failed + status.pending;
  const translating = status.pending > 0 && !status.stopped;
  const canRetry = status.failedParagraphs.some((paragraph) => paragraph.canRetry);

  if (translating) {
    return (
      <div className="translation-progress">
        <output
          className="translation-progress__count"
          aria-label={t('translation.translatedProgress', { done: translated, total: total })}
          aria-live="polite"
        >
          <progress max={total} value={translated} aria-hidden="true" />
          <span>
            <span className="translation-progress__caption">
              {t('translation.translatedCaption')}{' '}
            </span>
            {translated}/{total}
          </span>
        </output>
        <Button
          className="translation-progress__stop"
          disabled={disabled}
          onClick={onStop}
          aria-label={t('translation.stopLabel')}
        >
          {t('translation.stop')}
        </Button>
      </div>
    );
  }

  if (!failed || status.stopped) return null;
  return (
    <Button
      className="translation-progress__retry"
      disabled={disabled || !canRetry}
      title={canRetry ? t('translation.retryAll') : t('translation.waitRateLimit')}
      aria-label={t('translation.failedRetry', { failed: failed })}
      onClick={onRetry}
    >
      <Icon name="warning" />
      <span>
        {failed}
        <span className="translation-progress__caption"> {t('translation.retryCaption')}</span>
      </span>
    </Button>
  );
}

export function TranslationDetails({
  status,
  language,
  model,
  disabled,
  trigger,
  focusOnOpen,
  onDismiss,
  onSettings,
  onResume,
  onTurnOff,
}: StatusProps & {
  language: string;
  model: string;
  disabled: boolean;
  trigger: RefObject<HTMLButtonElement | null>;
  focusOnOpen: boolean;
  onDismiss(): void;
  onSettings(): void;
  onResume(): void;
  onTurnOff(): void;
}) {
  const { t } = useTranslation();
  const panel = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (focusOnOpen) panel.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [focusOnOpen]);

  useEffect(() => {
    function dismissOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !panel.current?.contains(event.target) &&
        !trigger.current?.contains(event.target)
      ) {
        onDismiss();
      }
    }

    function dismissWithEscape(event: KeyboardEvent) {
      if (
        event.key !== 'Escape' ||
        event.isComposing ||
        event.defaultPrevented ||
        document.querySelector('dialog[open]')
      )
        return;
      event.preventDefault();
      if (panel.current?.contains(document.activeElement)) trigger.current?.focus();
      onDismiss();
    }

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissWithEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissWithEscape);
    };
  }, [onDismiss, trigger]);

  const translated = status.translations.length;
  const failed = status.failedParagraphs.length;
  const total = translated + status.pending + failed;
  const complete = !status.stopped && !status.pending && !failed;
  const heading = status.stopped ? t('translation.stopped') : t('translation.reading');
  return (
    <section
      ref={panel}
      id="translation-details"
      className="translation-details"
      role="dialog"
      aria-label={heading}
    >
      <div className="translation-details__header">
        <strong>{heading}</strong>
        {total > 0 && (
          <span className="translation-details__count" data-complete={complete || undefined}>
            {complete && <Icon name="check" />}
            {translated}/{total}
          </span>
        )}
      </div>
      <p>
        {total === 0 && !status.tooLong
          ? t('translation.nothingToTranslate')
          : t('translation.details', { model: model, language: language })}
        {status.tooLong > 0 && <> {t('translation.tooLong', { total: status.tooLong })}</>}
      </p>
      <div className="translation-details__actions">
        <Button className="translation-details__settings" onClick={onSettings}>
          {t('translation.settings')}
        </Button>
        {status.stopped && (
          <Button variant="primary" onClick={onResume} disabled={disabled}>
            {t('translation.resume')}
          </Button>
        )}
        <Button variant="outline" onClick={onTurnOff} disabled={disabled}>
          {t('translation.disableForDocument')}
        </Button>
      </div>
    </section>
  );
}

export function TranslationFootnote({ status, language }: StatusProps & { language: string }) {
  const { t } = useTranslation();
  const translated = status.translations.length;
  const failed = status.failedParagraphs.length;
  const message = status.stopped
    ? t('translation.stopped')
    : status.pending
      ? t('translation.translating')
      : failed
        ? t('translation.translatedSummary', { done: translated, total: translated + failed })
        : t('translation.bilingual');
  const label = `${message} · ${language}`;
  return (
    <span className="translation-footnote" title={label}>
      {label}
    </span>
  );
}
