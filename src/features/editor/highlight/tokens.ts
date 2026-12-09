import './highlight.css';

export interface CodeTokens {
  from: number;
  to: number;
  className: string;
}

export interface CodeRegion {
  from: number;
  language: string;
  text: string;
}

const MAX_HIGHLIGHT_CHARS = 30_000;
const TOKEN_CACHE_SIZE = 64;
const cache = new Map<string, Promise<CodeTokens[]>>();

async function readTokens(language: string, source: string): Promise<CodeTokens[]> {
  const { highlightMarkup } = await import('./languages');
  const markup = await highlightMarkup(source, language);
  if (!markup) return [];
  const container = document.createElement('template');
  container.innerHTML = markup;
  if (container.content.textContent !== source) return [];

  const spans: CodeTokens[] = [];
  let offset = 0;
  function collect(node: Node, classes: string[]) {
    if (node.nodeType === Node.TEXT_NODE) {
      const to = offset + (node.nodeValue?.length ?? 0);
      if (classes.length && offset < to)
        spans.push({ from: offset, to, className: classes.join(' ') });
      offset = to;
    } else if (node instanceof HTMLSpanElement) {
      const trusted = Array.from(node.classList).filter((name) =>
        /^hljs-[a-z_][\w-]*$/i.test(name),
      );
      node.childNodes.forEach((child) => collect(child, [...classes, ...trusted]));
    }
  }
  container.content.childNodes.forEach((child) => collect(child, []));
  return spans;
}

async function tokensFor(region: CodeRegion): Promise<CodeTokens[]> {
  if (!region.language || !region.text || region.text.length > MAX_HIGHLIGHT_CHARS) return [];
  const key = `${region.language}\0${region.text}`;
  let pending = cache.get(key);
  if (!pending) {
    if (cache.size >= TOKEN_CACHE_SIZE) {
      const first = cache.keys().next().value;
      if (first !== undefined) cache.delete(first);
    }
    pending = readTokens(region.language, region.text).catch(() => []);
    cache.set(key, pending);
  }
  const tokens = await pending;
  return tokens.map(({ from, to, className }) => ({
    from: region.from + from,
    to: region.from + to,
    className,
  }));
}

export async function highlightRegions(regions: CodeRegion[]) {
  return (await Promise.all(regions.map(tokensFor))).flat();
}
