import { useTranslation } from 'react-i18next';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import { refreshEditorLabels } from '../localization';
import type { PreviewBlock } from './blocks';
import { createPreview } from './mount';

interface SourcePreviewProps {
  revision: number;
  composing: boolean;
  readMarkdown(): string | null;
}

function PreviewCard({ block, composing }: { block: PreviewBlock; composing: boolean }) {
  const { t, i18n } = useTranslation();
  const target = useRef<HTMLDivElement>(null);
  const composition = useRef(composing);
  useLayoutEffect(() => {
    composition.current = composing;
  }, [composing]);
  useEffect(() => {
    if (!target.current) return;
    const preview = createPreview(target.current, {
      kind: block.kind,
      isComposing: () => composition.current,
    });
    preview.update(block.source);
    return () => preview.destroy();
  }, [block.kind, block.source]);

  useLayoutEffect(() => {
    if (target.current) refreshEditorLabels(target.current);
  }, [i18n.resolvedLanguage]);

  return (
    <article className="preview-deck__block">
      <div className="preview-surface" ref={target} />
      <details>
        <summary>
          {block.kind === 'mermaid' ? t('editor.mermaidSource') : t('editor.htmlSource')}
        </summary>
        <pre>{block.source}</pre>
      </details>
    </article>
  );
}

const PREVIEW_PARSE_DELAY_MS = 180;

export function SourcePreview({ revision, composing, readMarkdown }: SourcePreviewProps) {
  const { t } = useTranslation();
  const [blocks, setBlocks] = useState<PreviewBlock[] | null>(null);
  const readLatest = useEffectEvent(readMarkdown);
  useEffect(() => {
    if (composing) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      const markdown = readLatest();
      if (markdown === null) return;
      void import('./blocks')
        .then(({ previewBlocks }) => {
          if (!cancelled) setBlocks(previewBlocks(markdown));
        })
        .catch(() => {
          if (!cancelled) setBlocks([]);
        });
    }, PREVIEW_PARSE_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [revision, composing]);

  return (
    <section className="preview-deck" aria-label={t('editor.previewTitle')}>
      <h2>{t('editor.previewTitle')}</h2>
      {blocks === null && <p>{t('editor.previewLoading')}</p>}
      {blocks?.length === 0 && <p>{t('editor.previewEmpty')}</p>}
      {blocks?.map((block) => (
        <PreviewCard key={`${block.kind}:${block.offset}`} block={block} composing={composing} />
      ))}
    </section>
  );
}
