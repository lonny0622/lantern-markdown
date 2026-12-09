const subscribers = new Set<() => void>();
let observer: MutationObserver | undefined;

export function diagramTheme() {
  return document.documentElement.dataset.theme ?? 'light';
}

export function onDiagramThemeChange(update: () => void): () => void {
  if (!observer) {
    observer = new MutationObserver(() => subscribers.forEach((subscriber) => subscriber()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  }
  subscribers.add(update);
  return () => {
    subscribers.delete(update);
    if (subscribers.size) return;
    observer?.disconnect();
    observer = undefined;
  };
}
