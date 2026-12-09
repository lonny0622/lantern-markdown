import { useEffect, useEffectEvent, useMemo, useState, type RefObject } from 'react';

import type { EditorSurfaceHandle } from '../editor-surface';
import { buildOutline, type EditorHeading } from './entries';

interface OutlineOptions {
  tabId: string | null;
  documentKey: string;
  revisionKey: string;
  editor: () => EditorSurfaceHandle | null;
  viewport: RefObject<HTMLElement | null>;
  visible: boolean;
  composing: boolean;
}

const HEADING_REFRESH_MS = 100;
const HEADING_PARSE_ATTEMPTS = 10;
const SCROLL_MARGIN_PX = 8;
const EMPTY_COLLAPSED: ReadonlySet<string> = new Set();
const EMPTY_HEADINGS: EditorHeading[] = [];

export function useDocumentOutline({
  tabId,
  documentKey,
  revisionKey,
  editor,
  viewport,
  visible,
  composing,
}: OutlineOptions) {
  const [index, setIndex] = useState<{
    documentKey: string;
    revisionKey: string;
    headings: EditorHeading[];
  } | null>(null);
  const [location, setLocation] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState(new Map<string, ReadonlySet<string>>());

  const currentTitleIndex = index?.documentKey === documentKey ? index : null;
  const headingPositions = currentTitleIndex?.headings ?? EMPTY_HEADINGS;
  const isCurrent = currentTitleIndex?.revisionKey === revisionKey;
  const entries = useMemo(() => buildOutline(headingPositions), [headingPositions]);
  const getHeadings = useEffectEvent(() => editor()?.readHeadings() ?? null);

  useEffect(() => {
    if (!tabId || !visible || composing) return;
    let attempts = 0;
    let timer = window.setTimeout(refresh, HEADING_REFRESH_MS);
    function refresh() {
      const headings = getHeadings();
      if (headings !== null) setIndex({ documentKey, revisionKey, headings });
      else if (++attempts < HEADING_PARSE_ATTEMPTS)
        timer = window.setTimeout(refresh, HEADING_REFRESH_MS);
    }
    return () => window.clearTimeout(timer);
  }, [tabId, documentKey, revisionKey, visible, composing]);

  function topOfReadingArea() {
    return viewport.current?.getBoundingClientRect().top ?? 0;
  }

  function locate() {
    if (!visible || !isCurrent || !headingPositions.length || !viewport.current) return;
    const active = editor();
    if (!active) return;
    const edge = topOfReadingArea() + SCROLL_MARGIN_PX + 1;
    let first = 0;
    let last = headingPositions.length;
    while (first < last) {
      const middle = Math.floor((first + last) / 2);
      const top = active.headingTop(headingPositions[middle]!.position);
      if (top === null) return;
      if (top <= edge) first = middle + 1;
      else last = middle;
    }
    setLocation(first > 0 ? headingPositions[first - 1]!.position : null);
  }

  const refreshLocation = useEffectEvent(locate);
  useEffect(() => {
    if (!visible || !index) return;
    const frame = window.requestAnimationFrame(() => refreshLocation());
    return () => window.cancelAnimationFrame(frame);
  }, [index, visible]);

  function navigate(position: number) {
    const area = viewport.current;
    const y = editor()?.headingTop(position);
    if (
      !isCurrent ||
      !area ||
      y == null ||
      !headingPositions.some((item) => item.position === position)
    )
      return false;
    area.scrollTop += y - topOfReadingArea() - SCROLL_MARGIN_PX;
    locate();
    return true;
  }

  function toggle(id: string) {
    if (!tabId) return;
    setCollapsed((previous) => {
      const choices = new Set(previous.get(tabId) ?? []);
      if (choices.has(id)) choices.delete(id);
      else choices.add(id);
      return new Map(previous).set(tabId, choices);
    });
  }

  function collapseAll() {
    if (!tabId) return;
    const groups = new Set<string>();
    const collect = (items: typeof entries) => {
      for (const entry of items) {
        if (!entry.children.length) continue;
        groups.add(entry.id);
        collect(entry.children);
      }
    };
    collect(entries);
    setCollapsed((previous) => new Map(previous).set(tabId, groups));
  }

  return {
    entries,
    loading: !currentTitleIndex,
    current: isCurrent,
    activePosition: isCurrent ? location : null,
    collapsed: (tabId && collapsed.get(tabId)) || EMPTY_COLLAPSED,
    navigate,
    locate,
    toggle,
    collapseAll,
  };
}
