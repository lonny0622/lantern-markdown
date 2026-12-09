import type { EditorMode } from '../../features/editor';
import { Button, Disclosure, Icon, IconButton } from '../../ui/primitives';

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
  bilingual?: { enabled: boolean; toggle(button: HTMLButtonElement): void };
}

export function DocumentControls(props: DocumentControlsProps) {
  const { mode, disabled, preview, bilingual } = props;
  const formatted = mode !== 'source';

  return (
    <div className="document-controls" aria-label="文档操作">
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
          <Icon name="type" />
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
          aria-pressed={bilingual.enabled}
          disabled={disabled}
          aria-label={bilingual.enabled ? '关闭双语' : '开启双语'}
          title={bilingual.enabled ? '关闭双语' : '开启双语'}
          onClick={(event) => bilingual.toggle(event.currentTarget)}
        >
          <Icon name="translate" />
          <span>双语</span>
        </Button>
      )}
      <IconButton icon="save" label="保存" onClick={props.save} disabled={disabled} />
      <Disclosure icon="more" label="更多文档操作">
        {(close) => (
          <>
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
