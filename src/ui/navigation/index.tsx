import {
  useEffect,
  useRef,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type UIEvent,
} from 'react';

import './navigation.css';

const SCROLLBAR_HOVER_WIDTH_PX = 20;
const SCROLLBAR_HIDE_DELAY_MS = 650;
const MAX_STICKY_ANCESTORS = 3;
type ScrollbarEdge = 'left' | 'right';

export function useAutoHideScrollbar(edge: ScrollbarEdge = 'right') {
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  return {
    onScroll({ currentTarget }: UIEvent<HTMLElement>) {
      currentTarget.setAttribute('data-scrolling', '');
      clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => {
        currentTarget.removeAttribute('data-scrolling');
      }, SCROLLBAR_HIDE_DELAY_MS);
    },
    onPointerMove({ currentTarget, clientX, pointerType }: PointerEvent<HTMLElement>) {
      if (pointerType === 'touch') return;
      const bounds = currentTarget.getBoundingClientRect();
      const distance = edge === 'left' ? clientX - bounds.left : bounds.right - clientX;
      currentTarget.toggleAttribute(
        'data-scrollbar-hover',
        distance >= 0 && distance < SCROLLBAR_HOVER_WIDTH_PX,
      );
    },
    onPointerLeave({ currentTarget }: PointerEvent<HTMLElement>) {
      currentTarget.removeAttribute('data-scrollbar-hover');
    },
  };
}

/** 展开的父行仍在自己的分支内，分支离场时由浏览器自然顶走。 */
export function stickyAncestor(depth: number, expanded: boolean) {
  if (!expanded || depth >= MAX_STICKY_ANCESTORS) return {};
  return {
    'data-sticky-ancestor': '',
    style: {
      '--navigation-sticky-depth': depth,
      '--navigation-sticky-layer': MAX_STICKY_ANCESTORS - depth,
    } as CSSProperties,
  };
}

export function NavigationScroll({
  children,
  edge = 'right',
}: {
  children: ReactNode;
  edge?: ScrollbarEdge;
}) {
  const scrollbar = useAutoHideScrollbar(edge);
  return (
    <div className="navigation-scroll auto-scrollbar" data-scrollbar-edge={edge} {...scrollbar}>
      <div className="navigation-scroll__content">{children}</div>
    </div>
  );
}
