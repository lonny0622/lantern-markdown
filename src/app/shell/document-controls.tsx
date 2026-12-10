import type { ReactNode, Ref } from 'react';

import type { EditorMode } from '../../features/editor';
import { Button, Disclosure, Icon } from '../../ui/primitives';

interface DocumentControlsProps {
  mode: EditorMode | null;
  disabled: boolean;
  save(): void;
  saveAs(): void;
  open(): void;
  openFolder(): void;
  switchMode(): void;
  insertTable(): void;
  preview: { visible: boolean; toggle(): void };
  translationProgress?: ReactNode;
  bilingual?: {
    language: string | null;
    buttonRef: Ref<HTMLButtonElement>;
    disabled: boolean;
    detailsOpen: boolean;
    activate(button: HTMLButtonElement): void;
  };
}

export function DocumentControls(props: DocumentControlsProps) {
  const { mode, disabled, preview, bilingual } = props;
  const formatted = mode !== 'source';

  return (
    <div className="document-controls" aria-label="文档操作">
      {formatted && props.translationProgress}
      <div className="document-controls__modes" role="group" aria-label="编辑模式">
        <Button
          aria-label="可视编辑"
          aria-pressed={formatted}
          disabled={disabled}
          onClick={() => {
            if (!formatted) props.switchMode();
          }}
          title="可视编辑"
        >
          <Icon name="eye" />
          <span>可视</span>
        </Button>
        <Button
          aria-label="查看源码"
          aria-pressed={!formatted}
          disabled={disabled}
          onClick={() => {
            if (formatted) props.switchMode();
          }}
          title="查看源码"
        >
          <Icon name="source" />
          <span>源码</span>
        </Button>
      </div>
      {formatted && bilingual && (
        <Button
          className="document-controls__bilingual"
          ref={bilingual.buttonRef}
          aria-pressed={!!bilingual.language}
          aria-expanded={bilingual.language ? bilingual.detailsOpen : undefined}
          aria-controls={bilingual.detailsOpen ? 'translation-details' : undefined}
          disabled={bilingual.disabled}
          aria-label={bilingual.language ? `双语选项 · ${bilingual.language}` : '开启双语'}
          title={bilingual.language ? `双语选项 · ${bilingual.language}` : '开启双语'}
          onClick={(event) => bilingual.activate(event.currentTarget)}
        >
          <Icon name="translate" />
          <span className="document-controls__bilingual-label">
            {bilingual.language ? `双语 · ${bilingual.language}` : '双语'}
          </span>
        </Button>
      )}
      <Disclosure icon="more" label="更多文档操作">
        {(close) => (
          <>
            <Button
              disabled={disabled}
              onClick={() => {
                close();
                props.save();
              }}
            >
              保存
            </Button>
            <Button
              onClick={() => {
                close();
                props.open();
              }}
            >
              打开文件…
            </Button>
            <Button
              onClick={() => {
                close();
                props.openFolder();
              }}
            >
              打开文件夹…
            </Button>
            <Button
              disabled={disabled}
              onClick={() => {
                close();
                props.saveAs();
              }}
            >
              另存为…
            </Button>
            {formatted ? (
              <Button
                disabled={disabled}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  close();
                  props.insertTable();
                }}
              >
                插入表格
              </Button>
            ) : (
              <Button
                aria-pressed={preview.visible}
                onClick={() => {
                  close();
                  preview.toggle();
                }}
              >
                {preview.visible ? '收起图表与 HTML' : '图表与 HTML'}
              </Button>
            )}
          </>
        )}
      </Disclosure>
    </div>
  );
}
