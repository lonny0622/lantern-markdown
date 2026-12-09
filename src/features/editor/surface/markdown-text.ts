const BOM = '\uFEFF';

export function splitMarkdown(markdown: string) {
  const bom = markdown.startsWith(BOM) ? BOM : '';
  const body = markdown.slice(bom.length);
  const hasCrLf = body.includes('\r\n');
  const withoutCrLf = body.replaceAll('\r\n', '');
  const canPreserveLineEndings =
    !/\r/.test(withoutCrLf) && !(hasCrLf && withoutCrLf.includes('\n'));
  const lineSeparator = hasCrLf && canPreserveLineEndings ? '\r\n' : '\n';
  return { bom, body, lineSeparator, canPreserveLineEndings };
}

export function shouldOpenAsSource(markdown: string): boolean {
  const { body, canPreserveLineEndings } = splitMarkdown(markdown);
  // 样机优先保留可视内核当前未承诺往返的结构。
  return (
    !canPreserveLineEndings ||
    /^---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.test(body) ||
    /^ {0,3}(?:\[[^\]]+\]:|:::|\$\$)/m.test(body) ||
    /<!--|<\/?[a-z][\w:-]*(?=\s|\/?>)/i.test(body)
  );
}
