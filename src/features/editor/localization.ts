import { i18n, type MessageKey } from '../../i18n';

type Target = 'textContent' | 'aria-label' | 'title' | 'alt';

const labels = new WeakMap<HTMLElement, Partial<Record<Target, MessageKey>>>();

/** 只更新编辑器生成的界面节点，正文节点与编辑器状态不参与语言切换。 */
export function labelEditorElement(
  element: HTMLElement,
  key: MessageKey | null,
  target: Target = 'textContent',
) {
  const messages = labels.get(element) ?? {};
  if (key) messages[target] = key;
  else delete messages[target];
  if (Object.keys(messages).length) {
    labels.set(element, messages);
    element.dataset.editorLabel = '';
  } else {
    labels.delete(element);
    delete element.dataset.editorLabel;
  }
  writeLabel(element, target, key ? i18n.t(key) : '');
}

function writeLabel(element: HTMLElement, target: Target, text: string) {
  if (target === 'textContent') {
    if (element.textContent !== text) element.textContent = text;
  } else if (element.getAttribute(target) !== text) {
    element.setAttribute(target, text);
  }
}

export function refreshEditorLabels(container: HTMLElement) {
  for (const element of container.querySelectorAll<HTMLElement>('[data-editor-label]')) {
    const messages = labels.get(element);
    if (!messages) continue;
    for (const [target, key] of Object.entries(messages)) {
      writeLabel(element, target as Target, i18n.t(key));
    }
  }
}
