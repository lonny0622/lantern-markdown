import { useLayoutEffect, useState, type RefObject } from 'react';

import {
  getInlineSidebars,
  getSidebarCapacity,
  type Sidebar,
  type SidebarCapacity,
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
  setExpanded: (preferences: SidebarPreferences) => void,
) {
  const [capacity, setCapacity] = useState<SidebarCapacity>('overlay');
  const [requestedOverlay, setRequestedOverlay] = useState<Sidebar | null>(null);

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    setCapacity(getSidebarCapacity(element.clientWidth));
    const observer = new ResizeObserver(([measurement]) => {
      if (measurement) setCapacity(getSidebarCapacity(measurement.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [frame]);

  const inline = getInlineSidebars(capacity, expanded);
  const overlayHasInlineSpace =
    requestedOverlay !== null &&
    getInlineSidebars(capacity, { ...expanded, [requestedOverlay]: true })[requestedOverlay];
  const overlay = overlayHasInlineSpace ? null : requestedOverlay;

  useLayoutEffect(() => {
    if (overlayHasInlineSpace) setRequestedOverlay(null);
  }, [overlayHasInlineSpace]);

  function close(sidebar: Sidebar) {
    if (inline[sidebar]) setExpanded({ ...expanded, [sidebar]: false });
    if (requestedOverlay === sidebar) setRequestedOverlay(null);
  }

  function toggle(sidebar: Sidebar) {
    if (inline[sidebar] || overlay === sidebar) {
      close(sidebar);
      return;
    }
    const next = { ...expanded, [sidebar]: true };
    if (getInlineSidebars(capacity, next)[sidebar]) {
      setExpanded(next);
      setRequestedOverlay(null);
    } else {
      setRequestedOverlay(sidebar);
    }
  }

  return { inline, overlay, close, toggle };
}
