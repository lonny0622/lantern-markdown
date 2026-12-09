import DOMPurify from 'dompurify';

import { diagramTheme } from './theme';

const sanitizer = DOMPurify(window);

const MAX_DIAGRAM_CHARS = 32_000;
const MAX_DIAGRAM_EDGES = 400;
const CACHE_LIMIT = 16;
const cache = new Map<string, Promise<string>>();
let queue = Promise.resolve();
let nextId = 0;

function color(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--ln-color-${name}`).trim();
}

async function render(source: string, theme: string): Promise<string> {
  // 文档中的配置不得修改安全策略，也不能开启富 HTML 标签。
  if (!source.trim() || source.length > MAX_DIAGRAM_CHARS || /%%\s*\{|^\s*---/.test(source)) {
    throw new Error('unsupported-diagram');
  }
  const { default: mermaid } = await import('mermaid');
  if (diagramTheme() !== theme) throw new Error('stale-diagram-theme');
  const fontFamily = getComputedStyle(document.documentElement)
    .getPropertyValue('--ln-type-doc-body-family')
    .trim();
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    htmlLabels: false,
    maxTextSize: MAX_DIAGRAM_CHARS,
    maxEdges: MAX_DIAGRAM_EDGES,
    layout: 'dagre',
    theme: 'base',
    fontFamily,
    themeVariables: {
      darkMode: theme === 'dark',
      background: color('surface-canvas'),
      primaryColor: color('surface-code'),
      secondaryColor: color('surface-selection'),
      tertiaryColor: color('surface-chrome'),
      primaryTextColor: color('text-body'),
      primaryBorderColor: color('border-strong'),
      lineColor: color('text-secondary'),
      textColor: color('text-body'),
      actorTextColor: color('text-body'),
      signalTextColor: color('text-body'),
      noteBkgColor: color('surface-selection'),
      noteTextColor: color('text-body'),
    },
  });
  const stage = document.createElement('div');
  stage.className = 'diagram-measurement';
  stage.setAttribute('aria-hidden', 'true');
  document.body.append(stage);
  try {
    const { svg } = await mermaid.render(`lantern-diagram-${++nextId}`, source, stage);
    if (diagramTheme() !== theme) throw new Error('stale-diagram-theme');
    // SVG 只以非交互图片展示，渲染器的事件绑定从不挂载。
    const clean = sanitizer.sanitize(svg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ['foreignObject', 'a', 'image', 'use', 'script', 'animate', 'set'],
      FORBID_ATTR: ['href', 'xlink:href', 'src'],
      RETURN_DOM_FRAGMENT: true,
    });
    const image = clean?.firstElementChild;
    if (!(image instanceof SVGSVGElement)) throw new Error('invalid-diagram-output');
    const { width, height } = image.viewBox.baseVal;
    if (width > 0 && height > 0) {
      // 没有像素尺寸的 SVG 作为图片加载时，WebKit 会使用 150px 的默认高度。
      image.setAttribute('width', String(Math.ceil(width)));
      image.setAttribute('height', String(Math.ceil(height)));
    }
    return new XMLSerializer().serializeToString(image);
  } finally {
    stage.remove();
  }
}

export function renderDiagram(source: string, theme: string): Promise<string> {
  const key = `${theme}\0${source}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const result = queue.then(() => render(source, theme));
  queue = result.then(
    () => undefined,
    () => undefined,
  );
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, result);
  void result.catch(() => {
    if (cache.get(key) === result) cache.delete(key);
  });
  return result;
}
