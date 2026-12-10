import type { MessageKey } from '../../../../../i18n';
import { labelEditorElement } from '../../../localization';
const FEEDBACK_MS = 1_600;

export function createCodeCopyButton(copy: () => Promise<void> | undefined) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button editor-code-block__copy';
  labelEditorElement(button, 'editor.copyCode', 'title');
  labelEditorElement(button, 'editor.copyCode', 'aria-label');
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

  function report(message: MessageKey, state: 'done' | 'error') {
    if (disposed) return;
    button.dataset.copyState = state;
    labelEditorElement(status, message);
    timer = setTimeout(() => {
      labelEditorElement(status, null);
      delete button.dataset.copyState;
    }, FEEDBACK_MS);
  }

  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    if (disposed || copying) return;
    const pending = copy();
    if (!pending) return;
    clearTimeout(timer);
    labelEditorElement(status, null);
    delete button.dataset.copyState;
    copying = true;
    button.setAttribute('aria-disabled', 'true');
    void pending
      .then(
        () => report('editor.copied', 'done'),
        () => report('editor.copyFailed', 'error'),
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
