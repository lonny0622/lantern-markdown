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
      <h2 id="translation-consent-title">为此文档开启双语阅读？</h2>
      <p>
        《{title}》的可翻译段落
        {wordCount > 0 && `（约 ${wordCount.toLocaleString('zh-CN')} 词）`}
        将发送给你的翻译服务。
      </p>
      <dl className="translation-consent__destination">
        <dt>服务</dt>
        <dd>{destination}</dd>
        <dt>模型</dt>
        <dd>{model}</dd>
        <dt>目标语言</dt>
        <dd>{language}</dd>
      </dl>
      <p className="translation-consent__note">
        代码块、图表和表格不会发送。链接只发送正文中可见的文字。译文显示在各段原文下方，可阅读和复制，不会写入文件。
      </p>
      <form method="dialog" className="translation-consent__form">
        <label className="translation-consent__remember">
          <input ref={remember} type="checkbox" />
          本次运行不再询问此服务
        </label>
        <div className="translation-consent__actions">
          <Button className="translation-consent__settings" type="submit" value="settings">
            更改设置…
          </Button>
          <div className="translation-consent__decision">
            <Button autoFocus variant="outline" type="submit" value="cancel">
              取消
            </Button>
            <Button variant="primary" type="submit" value="enable">
              翻译此文档
            </Button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
