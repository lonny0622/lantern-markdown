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
          aria-label={`已翻译 ${translated}/${total} 段`}
          aria-live="polite"
        >
          <progress max={total} value={translated} aria-hidden="true" />
          <span>
            <span className="translation-progress__caption">已翻译 </span>
            {translated}/{total}
          </span>
        </output>
        <Button
          className="translation-progress__stop"
          disabled={disabled}
          onClick={onStop}
          aria-label="停止翻译"
        >
          停止
        </Button>
      </div>
    );
  }

  if (!failed || status.stopped) return null;
  return (
    <Button
      className="translation-progress__retry"
      disabled={disabled || !canRetry}
      title={canRetry ? '重试所有失败段落' : '服务限制了重试频率，请稍候'}
      aria-label={`${failed} 段失败，全部重试`}
      onClick={onRetry}
    >
      <Icon name="warning" />
      <span>
        {failed}
        <span className="translation-progress__caption"> 段失败 · 全部重试</span>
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
  const heading = status.stopped ? '翻译已停止' : '双语阅读';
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
          ? '当前没有可翻译段落。'
          : `使用 ${model} 翻译为${language}。译文不会写入文件或加入撤销历史。`}
        {status.tooLong > 0 && ` ${status.tooLong} 段超出长度限制。`}
      </p>
      <div className="translation-details__actions">
        <Button className="translation-details__settings" onClick={onSettings}>
          翻译设置…
        </Button>
        {status.stopped && (
          <Button variant="primary" onClick={onResume} disabled={disabled}>
            继续翻译
          </Button>
        )}
        <Button variant="outline" onClick={onTurnOff} disabled={disabled}>
          关闭此文档的双语
        </Button>
      </div>
    </section>
  );
}

export function TranslationFootnote({ status, language }: StatusProps & { language: string }) {
  const translated = status.translations.length;
  const failed = status.failedParagraphs.length;
  const message = status.stopped
    ? '翻译已停止'
    : status.pending
      ? '正在翻译'
      : failed
        ? `已翻译 ${translated}/${translated + failed}`
        : '双语';
  const label = `${message} · ${language}`;
  return (
    <span className="translation-footnote" title={label}>
      {label}
    </span>
  );
}
