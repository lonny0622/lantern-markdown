import { layoutMetrics } from '../../../ui/theme/metrics';

export type Sidebar = 'file-tree' | 'outline';
export type SidebarCapacity = 'overlay' | 'file-tree' | 'both';
export type SidebarPreferences = Record<Sidebar, boolean>;
type SidebarWidths = Record<Sidebar, number>;

export interface SidebarSize {
  widthPx: number;
  minPx: number;
  maxPx: number;
}

export const DEFAULT_SIDEBAR_WIDTHS: SidebarWidths = {
  'file-tree': layoutMetrics.fileTreeWidthPx,
  outline: layoutMetrics.outlineWidthPx,
};

export function getSidebarCapacity(widthPx: number): SidebarCapacity {
  const { fileTreeInlineMinWidthPx, outlineInlineMinWidthPx } = layoutMetrics;
  if (widthPx >= outlineInlineMinWidthPx) return 'both';
  if (widthPx >= fileTreeInlineMinWidthPx) return 'file-tree';
  return 'overlay';
}

export function getInlineSidebars(
  capacity: SidebarCapacity,
  expanded: SidebarPreferences,
): SidebarPreferences {
  return {
    'file-tree': expanded['file-tree'] && capacity !== 'overlay',
    outline: expanded.outline && capacity === 'both',
  };
}

export function clampSidebarWidth(widthPx: number, minPx: number, maxPx: number): number {
  return Math.max(minPx, Math.min(maxPx, Math.round(widthPx)));
}

export function getSidebarSizes(
  windowWidthPx: number,
  canInline: SidebarPreferences,
  inline: SidebarPreferences,
  widths: SidebarWidths,
): Record<Sidebar, SidebarSize> {
  const {
    sidebarMinWidthPx: minPx,
    sidebarMaxWidthPx,
    sidebarOverlayGapPx,
    sidebarEditorReservePx,
  } = layoutMetrics;
  const inlineBudget = windowWidthPx - sidebarEditorReservePx;
  const overlayBudget = windowWidthPx - sidebarOverlayGapPx;

  function size(sidebar: Sidebar, budget: number): SidebarSize {
    const maxPx = Math.max(minPx, Math.min(sidebarMaxWidthPx, Math.floor(budget)));
    return { widthPx: clampSidebarWidth(widths[sidebar], minPx, maxPx), minPx, maxPx };
  }

  // 窗口收窄时先给大纲保留最小宽度，再临时夹紧两侧的显示值。
  const fileTree = size(
    'file-tree',
    canInline['file-tree'] ? inlineBudget - (inline.outline ? minPx : 0) : overlayBudget,
  );
  const outline = size(
    'outline',
    canInline.outline ? inlineBudget - (inline['file-tree'] ? fileTree.widthPx : 0) : overlayBudget,
  );
  return {
    'file-tree':
      inline['file-tree'] && inline.outline
        ? size('file-tree', inlineBudget - outline.widthPx)
        : fileTree,
    outline,
  };
}
