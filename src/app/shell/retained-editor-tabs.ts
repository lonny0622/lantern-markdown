import type { DocumentTab } from '../../features/documents';

const MAX_RETAINED_VIEWS = 5;
// 用打开时的文本长度估算各标签的视图开销，单位为 UTF-16。
const MAX_RETAINED_SOURCE_UNITS = 1_450_000;

export function retainedEditorTabs(
  tabs: readonly DocumentTab[],
  activeId: string | null,
  pendingId: string | null,
): ReadonlySet<string> {
  const recent = tabs
    .filter((tab) => tab.visited && tab.markdown !== null)
    .sort((a, b) => b.visitOrder - a.visitOrder);
  const retained = new Set<string>();
  let used = 0;

  for (const tab of recent) {
    if (tab.tabId !== activeId && tab.tabId !== pendingId) continue;
    retained.add(tab.tabId);
    used += tab.markdown?.length ?? 0;
  }
  for (const tab of recent) {
    if (retained.size >= MAX_RETAINED_VIEWS) break;
    if (retained.has(tab.tabId)) continue;
    const size = tab.markdown?.length ?? 0;
    if (used + size > MAX_RETAINED_SOURCE_UNITS) break;
    retained.add(tab.tabId);
    used += size;
  }
  return retained;
}
