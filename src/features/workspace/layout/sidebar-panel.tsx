import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import type { Sidebar, SidebarSize } from './sidebar-layout';
import { SidebarSeparator } from './sidebar-separator';

import './sidebar.css';

export const SIDEBAR_LABELS: Record<Sidebar, string> = {
  'file-tree': '文件树',
  outline: '大纲',
};

interface SidebarPanelProps {
  sidebar: Sidebar;
  children?: ReactNode;
  overlay: boolean;
  visible: boolean;
  size: SidebarSize;
  onResize(widthPx: number): void;
  close: () => void;
  trigger: RefObject<HTMLButtonElement | null>;
}

export function SidebarPanel({
  sidebar,
  overlay,
  visible,
  size,
  onResize,
  close,
  trigger,
  children,
}: SidebarPanelProps) {
  const slot = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const label = SIDEBAR_LABELS[sidebar];
  const panelId = `workspace-${sidebar}`;
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    // 保留 DOM 完成退出过渡。失去可见性时立即归还焦点并停用交互。
    if (!visible && slot.current?.contains(document.activeElement)) trigger.current?.focus();
    element.inert = !visible;
    if (visible && overlay) element.focus({ preventScroll: true });
  }, [overlay, trigger, visible]);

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
    <div
      ref={slot}
      className={`sidebar-slot sidebar-slot--${sidebar}`}
      style={{ '--sidebar-saved-width': `${size.widthPx}px` } as CSSProperties}
      data-open={visible || undefined}
      data-overlay={overlay || undefined}
      onKeyDown={handleKey}
    >
      <aside
        ref={panel}
        id={panelId}
        className="sidebar"
        aria-label={label}
        aria-hidden={!visible || undefined}
        tabIndex={-1}
      >
        <div className="sidebar__heading">
          <h2>{label}</h2>
        </div>
        {children ?? <p>打开文档后显示标题索引</p>}
      </aside>
      {visible && (
        <SidebarSeparator
          slot={slot}
          panelId={panelId}
          label={`调整${label}宽度`}
          edge={sidebar === 'file-tree' ? 'right' : 'left'}
          size={size}
          onResize={onResize}
        />
      )}
    </div>
  );
}
