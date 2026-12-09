import { useLayoutEffect, useRef, type FormEvent, type SyntheticEvent } from 'react';

export function useModalDialog(request: boolean | object | null, canClose = true) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!request || !element || element.open) return;
    element.returnValue = '';
    element.showModal();
  }, [request]);

  function close(value = '') {
    const element = dialog.current;
    if (!element?.open || !canClose || element.dataset.closing) return;
    element.dataset.closing = 'true';
    // 退出过渡结束后才移除模态状态，期间正文与菜单撤销保持隔离。
    void Promise.allSettled(element.getAnimations().map((animation) => animation.finished)).then(
      () => {
        if (dialog.current === element && element.open) element.close(value);
        delete element.dataset.closing;
      },
    );
  }

  function onCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    close();
  }

  function onSubmit(event: FormEvent<HTMLDialogElement>) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.method !== 'dialog') return;
    event.preventDefault();
    close((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? '');
  }

  return { ref: dialog, onCancel, onSubmit };
}
