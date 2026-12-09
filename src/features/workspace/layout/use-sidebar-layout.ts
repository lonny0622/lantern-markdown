import {
  useLayoutEffect,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';

import {
  DEFAULT_SIDEBAR_WIDTHS,
  getInlineSidebars,
  getSidebarCapacity,
  getSidebarSizes,
  type Sidebar,
  type SidebarPreferences,
} from './sidebar-layout';

export function useSidebarPreferences(
  initial: SidebarPreferences = { 'file-tree': false, outline: false },
) {
  return useState(initial);
}

export function useSidebarLayout(
  frame: RefObject<HTMLElement | null>,
  expanded: SidebarPreferences,
  setExpanded: Dispatch<SetStateAction<SidebarPreferences>>,
) {
  const [windowWidthPx, setWindowWidthPx] = useState(0);
  const [widths, setWidths] = useState(DEFAULT_SIDEBAR_WIDTHS);
  const [requestedOverlay, setRequestedOverlay] = useState<Sidebar | null>(null);

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    setWindowWidthPx(element.clientWidth);
    const observer = new ResizeObserver(([measurement]) => {
      if (measurement) setWindowWidthPx(measurement.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [frame]);

  const capacity = getSidebarCapacity(windowWidthPx);
  const inline = getInlineSidebars(capacity, expanded);
  const canInline = getInlineSidebars(capacity, { 'file-tree': true, outline: true });
  const sizes = getSidebarSizes(windowWidthPx, canInline, inline, widths);
  const overlayHasInlineSpace =
    requestedOverlay !== null &&
    getInlineSidebars(capacity, { ...expanded, [requestedOverlay]: true })[requestedOverlay];
  const overlay = overlayHasInlineSpace ? null : requestedOverlay;

  useLayoutEffect(() => {
    if (overlayHasInlineSpace) setRequestedOverlay(null);
  }, [overlayHasInlineSpace]);

  function close(sidebar: Sidebar) {
    if (inline[sidebar]) setExpanded((previous) => ({ ...previous, [sidebar]: false }));
    if (requestedOverlay === sidebar) setRequestedOverlay(null);
  }

  function toggle(sidebar: Sidebar) {
    if (inline[sidebar] || overlay === sidebar) {
      close(sidebar);
      return;
    }
    const next = { ...expanded, [sidebar]: true };
    if (getInlineSidebars(capacity, next)[sidebar]) {
      setExpanded((previous) => ({ ...previous, [sidebar]: true }));
      setRequestedOverlay(null);
    } else {
      setRequestedOverlay(sidebar);
    }
  }

  function resize(sidebar: Sidebar, widthPx: number) {
    setWidths((previous) =>
      previous[sidebar] === widthPx ? previous : { ...previous, [sidebar]: widthPx },
    );
  }

  return { inline, canInline, sizes, overlay, close, toggle, resize };
}
