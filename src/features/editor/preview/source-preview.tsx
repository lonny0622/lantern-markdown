import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import type { PreviewBlock } from './blocks';
import { createPreview } from './mount';

interface SourcePreviewProps {
  revision: number;
  composing: boolean;
  readMarkdown(): string | null;
}

function PreviewCard({ block, composing }: { block: PreviewBlock; composing: boolean }) {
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

  return (
    <article className="preview-deck__block">
      <div className="preview-surface" ref={target} />
      <details>
        <summary>{block.kind === 'mermaid' ? 'Mermaid 源码' : 'HTML 源码'}</summary>
        <pre>{block.source}</pre>
      </details>
    </article>
  );
}

const PREVIEW_PARSE_DELAY_MS = 180;

export function SourcePreview({ revision, composing, readMarkdown }: SourcePreviewProps) {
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
    <section className="preview-deck" aria-label="图表和 HTML 预览">
      <h2>图表和 HTML 预览</h2>
      {blocks === null && <p>正在读取图表与 HTML…</p>}
      {blocks?.length === 0 && <p>当前文档没有可预览的图表或 HTML。</p>}
      {blocks?.map((block) => (
        <PreviewCard key={`${block.kind}:${block.offset}`} block={block} composing={composing} />
      ))}
    </section>
  );
}
