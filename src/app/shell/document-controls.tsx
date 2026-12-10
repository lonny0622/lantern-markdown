import { useTranslation } from 'react-i18next';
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
  editLink(): void;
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
  const { t } = useTranslation();
  const { mode, disabled, preview, bilingual } = props;
  const formatted = mode !== 'source';

  return (
    <div className="document-controls" aria-label={t('editor.actions')}>
      {formatted && props.translationProgress}
      <div className="document-controls__modes" role="group" aria-label={t('editor.modes')}>
        <Button
          aria-label={t('editor.formattedEditing')}
          aria-pressed={formatted}
          disabled={disabled}
          onClick={() => {
            if (!formatted) props.switchMode();
          }}
          title={t('editor.formattedEditing')}
        >
          <Icon name="eye" />
          <span>{t('editor.formatted')}</span>
        </Button>
        <Button
          aria-label={t('editor.showSource')}
          aria-pressed={!formatted}
          disabled={disabled}
          onClick={() => {
            if (formatted) props.switchMode();
          }}
          title={t('editor.showSource')}
        >
          <Icon name="source" />
          <span>{t('editor.source')}</span>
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
          aria-label={
            bilingual.language
              ? t('translation.options', { language: bilingual.language })
              : t('translation.enable')
          }
          title={
            bilingual.language
              ? t('translation.options', { language: bilingual.language })
              : t('translation.enable')
          }
          onClick={(event) => bilingual.activate(event.currentTarget)}
        >
          <Icon name="translate" />
          <span className="document-controls__bilingual-label">
            {bilingual.language
              ? t('translation.languageBadge', { language: bilingual.language })
              : t('translation.bilingual')}
          </span>
        </Button>
      )}
      <Disclosure icon="more" label={t('editor.moreActions')}>
        {(close) => (
          <>
            <Button
              disabled={disabled}
              onClick={() => {
                close();
                props.save();
              }}
            >
              {t('common.save')}
            </Button>
            <Button
              onClick={() => {
                close();
                props.open();
              }}
            >
              {t('common.openFileDialog')}
            </Button>
            <Button
              onClick={() => {
                close();
                props.openFolder();
              }}
            >
              {t('common.openFolderDialog')}
            </Button>
            <Button
              disabled={disabled}
              onClick={() => {
                close();
                props.saveAs();
              }}
            >
              {t('common.saveAs')}
            </Button>
            {formatted ? (
              <>
                <Button
                  disabled={disabled}
                  onClick={() => {
                    close();
                    props.editLink();
                  }}
                >
                  {t('editor.editLink')}
                </Button>
                <Button
                  disabled={disabled}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    close();
                    props.insertTable();
                  }}
                >
                  {t('editor.insertTable')}
                </Button>
              </>
            ) : (
              <Button
                aria-pressed={preview.visible}
                onClick={() => {
                  close();
                  preview.toggle();
                }}
              >
                {preview.visible ? t('editor.hidePreviews') : t('editor.previews')}
              </Button>
            )}
          </>
        )}
      </Disclosure>
    </div>
  );
}
