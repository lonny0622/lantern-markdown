import { labelEditorElement } from '../localization';
import { diagramTheme, onDiagramThemeChange } from './theme';

import './preview.css';

export type PreviewKind = 'mermaid' | 'html';

interface PreviewOptions {
  kind: PreviewKind;
  inline?: boolean;
  isComposing(): boolean;
}

const PREVIEW_DELAY_MS = 150;
const intersections = new WeakMap<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;

function observePreview(element: HTMLElement, change: (visible: boolean) => void) {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) intersections.get(entry.target)?.(entry.isIntersecting);
    },
    { rootMargin: '300px' },
  );
  intersections.set(element, change);
  observer.observe(element);
  return () => {
    observer?.unobserve(element);
    intersections.delete(element);
  };
}

export function createPreview(host: HTMLElement, options: PreviewOptions) {
  const { kind, inline, isComposing } = options;
  let revision = 0;
  let body = '';
  let imageUrl: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let visible = false;
  let nearViewport = false;
  let displayedSource: string | undefined;
  let displayedTheme: string | undefined;

  function clear() {
    clearTimeout(timer);
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = undefined;
    displayedSource = undefined;
    displayedTheme = undefined;
    host.replaceChildren();
  }

  function schedule() {
    clearTimeout(timer);
    const current = ++revision;
    const theme = kind === 'mermaid' ? diagramTheme() : undefined;
    if (!visible || (!nearViewport && !inline)) return;
    if (body === displayedSource && theme === displayedTheme) return;
    timer = setTimeout(() => void draw(current), PREVIEW_DELAY_MS);
  }

  async function draw(current: number) {
    if (current !== revision || !host.isConnected) return;
    if (isComposing()) {
      timer = setTimeout(() => void draw(current), PREVIEW_DELAY_MS);
      return;
    }
    const source = body;
    const theme = kind === 'mermaid' ? diagramTheme() : undefined;
    try {
      const rendered =
        theme !== undefined
          ? await import('./mermaid').then(({ renderDiagram }) => {
              if (current === revision) return renderDiagram(source, theme);
            })
          : await import('./html').then(({ renderSafeHtml }) => {
              if (current === revision) return renderSafeHtml(source, inline);
            });
      if (current !== revision || !host.isConnected || rendered === undefined) return;
      if (isComposing()) {
        timer = setTimeout(() => void draw(current), PREVIEW_DELAY_MS);
        return;
      }
      clear();
      displayedSource = source;
      displayedTheme = theme;
      if (typeof rendered === 'string') {
        imageUrl = URL.createObjectURL(new Blob([rendered], { type: 'image/svg+xml' }));
        const image = document.createElement('img');
        labelEditorElement(image, 'editor.mermaidDiagram', 'alt');
        image.src = imageUrl;
        host.append(image);
      } else if (rendered.textContent?.trim() || rendered.childElementCount) {
        host.append(rendered);
      } else if (!inline) {
        const status = document.createElement('span');
        labelEditorElement(status, 'editor.htmlSource');
        host.append(status);
      }
    } catch {
      if (current !== revision || !host.isConnected) return;
      if (isComposing()) {
        timer = setTimeout(() => void draw(current), PREVIEW_DELAY_MS);
        return;
      }
      clear();
      displayedSource = source;
      displayedTheme = theme;
      const status = document.createElement('span');
      status.className = 'preview-status';
      labelEditorElement(status, kind === 'mermaid' ? 'editor.diagramFailed' : 'editor.htmlFailed');
      host.append(status);
    }
  }

  const unobserve = observePreview(host, (near) => {
    nearViewport = near;
    if (near) schedule();
  });
  const stopTheme = kind === 'mermaid' ? onDiagramThemeChange(schedule) : undefined;
  return {
    update(source: string, show = true) {
      if (source === body && show === visible) return;
      body = source;
      visible = show;
      if (!visible) clear();
      schedule();
    },
    destroy() {
      revision += 1;
      visible = false;
      stopTheme?.();
      unobserve();
      clear();
    },
  };
}
