import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

import { checkContrast } from './tokens/contrast.mjs';
import { validateTokens } from './tokens/validate.mjs';

const SOURCE = new URL('../docs/02-design/20261208-design-system/tokens.json', import.meta.url);
const OUTPUT = new URL('../src/ui/theme/generated/', import.meta.url);
const NOTICE = 'Generated from the design system tokens.json.';

function values(prefix, group, transform = (value) => value) {
  return Object.entries(group).map(([name, value]) => [`--ln-${prefix}-${name}`, transform(value)]);
}

function fontStack(fonts) {
  return fonts.map((name) => (name.includes(' ') ? JSON.stringify(name) : name)).join(', ');
}

function typography(group) {
  return Object.entries(group).flatMap(([role, value]) => {
    const declarations = {
      family: `var(--ln-font-${value.family})`,
      size: `${value.sizePx}px`,
      'line-height': value.lineHeight,
      weight: value.weight,
    };
    if (value.emphasisWeight !== undefined) declarations['emphasis-weight'] = value.emphasisWeight;
    if (value.letterSpacingEm !== undefined)
      declarations['letter-spacing'] = `${value.letterSpacingEm}em`;
    return values(`type-${role}`, declarations);
  });
}

function makeRule(selector, declarations) {
  assert.equal(
    new Set(declarations.map(([key]) => key)).size,
    declarations.length,
    'Duplicate generated CSS name',
  );
  const lines = declarations.map(([key, value]) => `  ${key}: ${value};`);
  return [`${selector} {`, ...lines, '}'].join('\n');
}

function palette(tokens, theme) {
  return [
    ['color-scheme', theme],
    ...values('color', tokens.colors[theme]),
    ...values('elevation', tokens.elevation[theme]),
  ];
}

function generateCss(tokens) {
  const px = (value) => `${value}px`;
  const shared = [
    ...values('font', tokens.fontFamily, fontStack),
    ...typography(tokens.typography),
    ...values('space', tokens.spacePx, px),
    ...values('radius', tokens.radiusPx, px),
    ...values('layout', tokens.layoutPx, px),
    ...values('motion', tokens.motionMs, (value) => `${value}ms`),
    ...values('role', tokens.aliases, (target) => `var(--ln-color-${target.slice(6)})`),
  ];
  const dark = palette(tokens, 'dark');
  const systemDark = makeRule(':root:not([data-theme])', dark);
  return (
    [
      `/* ${NOTICE} */`,
      makeRule(':root', [...shared, ...palette(tokens, 'light')]),
      makeRule(':root[data-theme="dark"]', dark),
      makeRule('[data-preview-theme="light"]', palette(tokens, 'light')),
      makeRule('[data-preview-theme="dark"]', dark),
      [
        '@media (prefers-color-scheme: dark) {',
        ...systemDark.split('\n').map((line) => `  ${line}`),
        '}',
      ].join('\n'),
      '',
    ]
      .join('\n\n')
      .trimEnd() + '\n'
  );
}

function generateLayoutMetrics(layout) {
  const names = {
    fileTreeWidthPx: 'file-tree-width',
    outlineWidthPx: 'outline-width',
    readingMinViewportPx: 'reading-min-inline-viewport',
    sidebarMinWidthPx: 'sidebar-min-width',
    sidebarMaxWidthPx: 'sidebar-max-width',
    sidebarEditorReservePx: 'sidebar-editor-reserve',
    sidebarOverlayGapPx: 'sidebar-overlay-gap',
    fileTreeInlineMinWidthPx: 'file-tree-inline-min-width',
    outlineInlineMinWidthPx: 'outline-inline-min-width',
  };
  const lines = Object.entries(names).map(([name, key]) => {
    assert(Object.hasOwn(layout, key), `Missing layout metric: ${key}`);
    return `  ${name}: ${layout[key]},`;
  });
  return [`// ${NOTICE}`, 'export const layoutMetrics = {', ...lines, '} as const;', ''].join('\n');
}

async function writeIfChanged(name, contents) {
  const path = new URL(name, OUTPUT);
  const current = await readFile(path, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (contents !== current) await writeFile(path, contents, 'utf8');
}

const tokens = JSON.parse(await readFile(SOURCE, 'utf8'));
validateTokens(tokens);
const pairCount = checkContrast(tokens);
await mkdir(OUTPUT, { recursive: true });
await Promise.all([
  writeIfChanged('tokens.css', generateCss(tokens)),
  writeIfChanged('layout-metrics.ts', generateLayoutMetrics(tokens.layoutPx)),
]);
console.log(`Design tokens validated. Contrast checks: ${pairCount} per theme.`);
