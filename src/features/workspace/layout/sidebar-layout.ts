import { layoutMetrics } from '../../../ui/theme/metrics';

export type Sidebar = 'file-tree' | 'outline';
export type SidebarCapacity = 'overlay' | 'outline-only' | 'one' | 'both';
export type SidebarPreferences = Record<Sidebar, boolean>;

export function getSidebarCapacity(widthPx: number): SidebarCapacity {
  const { fileTreeWidthPx, outlineWidthPx, readingMinViewportPx } = layoutMetrics;
  if (widthPx >= readingMinViewportPx + fileTreeWidthPx + outlineWidthPx) return 'both';
  if (widthPx >= readingMinViewportPx + Math.max(fileTreeWidthPx, outlineWidthPx)) return 'one';
  if (widthPx >= readingMinViewportPx + outlineWidthPx) return 'outline-only';
  return 'overlay';
}

export function getInlineSidebars(
  capacity: SidebarCapacity,
  expanded: SidebarPreferences,
): SidebarPreferences {
  const fileTree = expanded['file-tree'] && (capacity === 'both' || capacity === 'one');
  const outline =
    expanded.outline &&
    (capacity === 'both' ||
      ((capacity === 'one' || capacity === 'outline-only') && !expanded['file-tree']));
  return { 'file-tree': fileTree, outline };
}
