import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

import { Button } from '../../../ui/primitives';
import type { Sidebar } from './sidebar-layout';

export const SIDEBAR_LABELS: Record<Sidebar, string> = {
  'file-tree': '文件树',
  outline: '大纲',
};

interface SidebarPanelProps {
  sidebar: Sidebar;
  children?: ReactNode;
  overlay: boolean;
  close: () => void;
  trigger: RefObject<HTMLButtonElement | null>;
}

export function SidebarPanel({ sidebar, overlay, close, trigger, children }: SidebarPanelProps) {
  const panel = useRef<HTMLElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (overlay) closer.current?.focus();
  }, [overlay]);

  useLayoutEffect(() => {
    const element = panel.current;
    const opener = trigger.current;
    return () => {
      // 缩放让侧栏卸载时，只归还该侧栏原先持有的焦点。
      if (element?.contains(document.activeElement)) opener?.focus();
    };
  }, [trigger]);

  function closeAndRestoreFocus() {
    close();
    trigger.current?.focus();
  }

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (overlay && event.key === 'Escape') {
      event.preventDefault();
      closeAndRestoreFocus();
    }
  }

  return (
    <aside
      ref={panel}
      id={`workspace-${sidebar}`}
      className={`sidebar sidebar--${sidebar}${overlay ? ' sidebar--overlay' : ''}`}
      aria-label={SIDEBAR_LABELS[sidebar]}
      onKeyDown={handleKey}
    >
      <div className="sidebar__heading">
        <h2>{SIDEBAR_LABELS[sidebar]}</h2>
        <Button
          ref={closer}
          onClick={closeAndRestoreFocus}
          aria-label={`收起${SIDEBAR_LABELS[sidebar]}`}
        >
          收起
        </Button>
      </div>
      {children ?? <p>打开文档后显示标题索引</p>}
    </aside>
  );
}
