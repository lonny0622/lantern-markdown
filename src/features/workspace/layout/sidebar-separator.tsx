import {
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';

import { clampSidebarWidth, type SidebarSize } from './sidebar-layout';

const KEYBOARD_STEP_PX = 16;

interface Drag {
  pointerId: number;
  originX: number;
  startWidthPx: number;
  widthPx: number;
  frame: number;
  handle: HTMLDivElement;
  slot: HTMLDivElement;
}

interface SidebarSeparatorProps {
  slot: RefObject<HTMLDivElement | null>;
  panelId: string;
  label: string;
  edge: 'left' | 'right';
  size: SidebarSize;
  onResize(widthPx: number): void;
}

function clearDrag(drag: Drag) {
  cancelAnimationFrame(drag.frame);
  drag.slot.style.removeProperty('--sidebar-live-width');
  delete drag.slot.dataset.resizing;
  if (drag.handle.hasPointerCapture(drag.pointerId)) {
    drag.handle.releasePointerCapture(drag.pointerId);
  }
}

export function SidebarSeparator({
  slot,
  panelId,
  label,
  edge,
  size,
  onResize,
}: SidebarSeparatorProps) {
  const drag = useRef<Drag | null>(null);
  const { minPx, maxPx, widthPx } = size;
  const direction = edge === 'right' ? 1 : -1;

  useLayoutEffect(
    () => () => {
      const current = drag.current;
      drag.current = null;
      if (current) clearDrag(current);
    },
    [edge, minPx, maxPx],
  );

  function begin(event: PointerEvent<HTMLDivElement>) {
    const element = slot.current;
    if (!element || drag.current || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    const startWidthPx = clampSidebarWidth(element.offsetWidth, minPx, maxPx);
    drag.current = {
      pointerId: event.pointerId,
      originX: event.clientX,
      startWidthPx,
      widthPx: startWidthPx,
      frame: 0,
      handle,
      slot: element,
    };
    element.style.setProperty('--sidebar-live-width', `${startWidthPx}px`);
    element.dataset.resizing = 'true';
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const width = clampSidebarWidth(
      current.startWidthPx + (event.clientX - current.originX) * direction,
      minPx,
      maxPx,
    );
    if (current.widthPx === width) return;
    current.widthPx = width;
    if (!current.frame) {
      current.frame = requestAnimationFrame(() => {
        current.frame = 0;
        // 高频指针事件只更新最新宽度，每帧最多布局一次。
        current.slot.style.setProperty('--sidebar-live-width', `${current.widthPx}px`);
      });
    }
  }

  function finish(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (commit) move(event);
    drag.current = null;
    if (commit && current.widthPx !== current.startWidthPx) onResize(current.widthPx);
    clearDrag(current);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    let target: number;
    switch (event.key) {
      case 'ArrowLeft':
        target = widthPx - KEYBOARD_STEP_PX * direction;
        break;
      case 'ArrowRight':
        target = widthPx + KEYBOARD_STEP_PX * direction;
        break;
      case 'Home':
        target = minPx;
        break;
      case 'End':
        target = maxPx;
        break;
      default:
        return;
    }
    event.preventDefault();
    onResize(clampSidebarWidth(target, minPx, maxPx));
  }

  return (
    <div
      className="sidebar-separator"
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={panelId}
      aria-valuemin={minPx}
      aria-valuemax={maxPx}
      aria-valuenow={widthPx}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={(event) => finish(event, true)}
      onPointerCancel={(event) => finish(event, false)}
      onLostPointerCapture={(event) => finish(event, false)}
      onKeyDown={onKeyDown}
    />
  );
}
