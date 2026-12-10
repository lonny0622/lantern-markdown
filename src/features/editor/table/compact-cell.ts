export const COMPACT_TABLE_CELL_ATTRIBUTE = 'data-compact-table-cell';

const MAX_COMPACT_TEXT_COLUMNS = 16;

function isCompactText(text: string) {
  let columns = 0;
  for (const character of text.trim()) {
    // 用保守的字符宽度估算筛选短值，实际列宽仍由表格布局按字体计算。
    columns += character.length === 1 && character.charCodeAt(0) <= 0xff ? 1 : 2;
    if (columns > MAX_COMPACT_TEXT_COLUMNS) return false;
  }
  return columns > 0;
}

export function setCompactTableCell(cell: HTMLElement, text: string | null) {
  cell.toggleAttribute(COMPACT_TABLE_CELL_ATTRIBUTE, text !== null && isCompactText(text));
}
