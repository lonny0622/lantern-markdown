const FEEDBACK_MS = 1_600;

export function createCodeCopyButton(copy: () => Promise<void> | undefined) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button editor-code-block__copy';
  button.title = '复制代码';
  button.setAttribute('aria-label', '复制代码');
  const glyph = document.createElement('span');
  glyph.className = 'editor-code-block__copy-glyph';
  glyph.setAttribute('aria-hidden', 'true');
  button.append(glyph);
  const status = document.createElement('span');
  status.className = 'editor-code-block__copy-status';
  status.setAttribute('role', 'status');

  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let copying = false;

  function report(message: string, state: 'done' | 'error') {
    if (disposed) return;
    button.dataset.copyState = state;
    status.textContent = message;
    timer = setTimeout(() => {
      status.textContent = '';
      delete button.dataset.copyState;
    }, FEEDBACK_MS);
  }

  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    if (disposed || copying) return;
    const pending = copy();
    if (!pending) return;
    clearTimeout(timer);
    status.textContent = '';
    delete button.dataset.copyState;
    copying = true;
    button.setAttribute('aria-disabled', 'true');
    void pending
      .then(
        () => report('已复制', 'done'),
        () => report('复制失败', 'error'),
      )
      .finally(() => {
        copying = false;
        button.removeAttribute('aria-disabled');
      });
  });

  return {
    button,
    status,
    destroy() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}
