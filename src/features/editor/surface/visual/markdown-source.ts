import type { ParsedMarkdown, SourceParser } from '@milkdown/kit/core';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';

type MarkdownSource = NonNullable<ParsedMarkdown['source']>;

interface ParagraphPatchOptions {
  original: MarkdownSource;
  baseline: ProseNode;
  current: ProseNode;
  selectedIndex: number;
  lineSeparator: string;
  parse: SourceParser;
  serializeBlock(from: number, to: number): string;
}

interface BlockRange {
  from: number;
  to: number;
}

const BLANK_LINE = /\r?\n[ \t]*\r?\n/;

export function patchParagraphs(options: ParagraphPatchOptions) {
  const { original, baseline, current, selectedIndex, lineSeparator, parse, serializeBlock } =
    options;
  const blocks = original.blocks;
  if (
    !blocks ||
    original.detached.length ||
    blocks.length !== baseline.childCount ||
    blocks.length !== current.childCount
  ) {
    return null;
  }

  let sourceOffset = 0;
  let documentOffset = 0;
  let delta = 0;
  let selected: BlockRange | undefined;
  const pieces: string[] = [];
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (!block) return null;
    const node = current.child(index);
    const previous = baseline.child(index);
    const from = documentOffset;
    documentOffset += node.nodeSize;
    const start = block.from + delta;

    if (!previous.eq(node)) {
      const before = blocks[index - 1];
      const after = blocks[index + 1];
      if (
        node.type.name !== 'paragraph' ||
        previous.type !== node.type ||
        (index > 0 &&
          (!before || !BLANK_LINE.test(original.source.slice(before.to, block.from)))) ||
        (index < blocks.length - 1 &&
          (!after || !BLANK_LINE.test(original.source.slice(block.to, after.from))))
      ) {
        return null;
      }

      // 空行隔开的普通段落可以独立往返。保留其余源码，避免草稿计时到期时
      // 在输入线程反复序列化和解析整份大文档。
      const text = serializeBlock(from, documentOffset)
        .replace(/\r?\n$/, '')
        .replace(/\r?\n/g, lineSeparator);
      // 首行缩进可能使前一块列表接管段落，须交给整篇验证。
      if (/^[ \t]/.test(text)) return null;
      const parsed = parse(text).doc;
      if (parsed.childCount !== 1 || !parsed.firstChild?.eq(node)) return null;
      pieces.push(original.source.slice(sourceOffset, block.from), text);
      sourceOffset = block.to;
      delta += text.length - (block.to - block.from);
    }
    if (index === selectedIndex) selected = { from: start, to: block.to + delta };
  }

  return {
    markdown: pieces.length
      ? pieces.join('') + original.source.slice(sourceOffset)
      : original.source,
    block: selected,
  };
}

export function keepBlockSpacing(original: MarkdownSource, candidate: MarkdownSource): string {
  const before = original.blocks;
  const after = candidate.blocks;
  if (!before || !after || original.source === candidate.source) return candidate.source;
  if (before.length !== after.length || original.detached.length || candidate.detached.length) {
    return candidate.source;
  }

  // Milkdown 改写一个块时也会重写相邻分隔符。块可逐个对应时沿用原间距，
  // 由调用方重新解析，确认分隔符没有改变 Markdown 的含义。
  const pieces: string[] = [];
  let previousEnd = 0;
  for (let index = 0; index < before.length; index += 1) {
    const oldBlock = before[index];
    const newBlock = after[index];
    if (!oldBlock || !newBlock) return candidate.source;
    pieces.push(original.source.slice(previousEnd, oldBlock.from));
    if (original.doc.child(index).eq(candidate.doc.child(index))) {
      pieces.push(original.source.slice(oldBlock.from, oldBlock.to));
    } else {
      pieces.push(candidate.source.slice(newBlock.from, newBlock.to));
    }
    previousEnd = oldBlock.to;
  }
  pieces.push(original.source.slice(previousEnd));
  return pieces.join('');
}

export function keepsUntouchedSource(
  original: MarkdownSource,
  candidate: MarkdownSource,
  baseline: ProseNode,
  live: ProseNode,
): boolean {
  const originalBlocks = original.blocks;
  const candidateBlocks = candidate.blocks;
  if (
    !originalBlocks ||
    !candidateBlocks ||
    original.detached.length ||
    candidate.detached.length
  ) {
    return false;
  }

  // ProseMirror 的不可变节点让未触及的顶层块在插入和删除后仍可按身份对齐。
  const originalIndex = new Map<ProseNode, number>();
  baseline.forEach((node, _offset, index) => originalIndex.set(node, index));
  let previousOldIndex = -2;
  let previousOldEnd = 0;
  let previousNewEnd = 0;
  for (let index = 0; index < live.childCount; index += 1) {
    const originalNode = original.doc.maybeChild(index);
    const candidateNode = candidate.doc.maybeChild(index);
    const sameParsedBlock = originalNode && candidateNode && originalNode.eq(candidateNode);
    const oldIndex = originalIndex.get(live.child(index)) ?? (sameParsedBlock ? index : undefined);
    if (oldIndex === undefined) {
      previousOldIndex = -2;
      continue;
    }
    const before = originalBlocks[oldIndex];
    const after = candidateBlocks[index];
    if (
      !before ||
      !after ||
      original.source.slice(before.from, before.to) !== candidate.source.slice(after.from, after.to)
    ) {
      return false;
    }
    if (
      (previousOldIndex + 1 === oldIndex || (oldIndex === 0 && index === 0)) &&
      original.source.slice(previousOldEnd, before.from) !==
        candidate.source.slice(previousNewEnd, after.from)
    ) {
      return false;
    }
    previousOldIndex = oldIndex;
    previousOldEnd = before.to;
    previousNewEnd = after.to;
  }
  return (
    previousOldIndex !== baseline.childCount - 1 ||
    original.source.slice(previousOldEnd) === candidate.source.slice(previousNewEnd)
  );
}
