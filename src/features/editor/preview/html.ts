import DOMPurify from 'dompurify';
import { marked } from 'marked';

import { setCompactTableCell } from '../table/compact-cell';

const sanitizer = DOMPurify(window);

const ALLOWED_TAGS = [
  'a',
  'abbr',
  'article',
  'b',
  'blockquote',
  'br',
  'caption',
  'code',
  'dd',
  'del',
  'details',
  'div',
  'dl',
  'dt',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'ins',
  'kbd',
  'li',
  'mark',
  'ol',
  'p',
  'pre',
  's',
  'section',
  'small',
  'span',
  'strong',
  'sub',
  'summary',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'u',
  'ul',
];
const ALLOWED_ATTR = ['abbr', 'align', 'colspan', 'open', 'rowspan', 'scope', 'start', 'title'];
const MAX_HTML_CHARS = 100_000;

export function renderSafeHtml(source: string, inline = false): DocumentFragment {
  if (source.length > MAX_HTML_CHARS) throw new Error('html-preview-too-large');
  const candidate = inline
    ? marked.parseInline(source, { async: false })
    : marked.parse(source, { async: false });
  // 不把解析结果挂入页面。消毒器返回脱离页面的节点，白名单不包含网络地址或脚本入口。
  const clean = sanitizer.sanitize(candidate, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    FORBID_CONTENTS: ['script', 'style', 'template', 'iframe', 'object', 'svg', 'math'],
    RETURN_DOM_FRAGMENT: true,
  });
  if (!clean) throw new Error('html-sanitizer-unavailable');
  for (const cell of clean.querySelectorAll<HTMLTableCellElement>('td, th')) {
    if (!cell.querySelector('br, pre, table, ul, ol, dl, details, blockquote')) {
      setCompactTableCell(cell, cell.textContent);
    }
  }
  return clean;
}
