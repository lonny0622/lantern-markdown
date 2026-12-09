import assert from 'node:assert/strict';

const TEXT_PAIRS = [
  ['text-body', 'surface-canvas'],
  ['text-heading', 'surface-canvas'],
  ['text-document-heading', 'surface-canvas'],
  ['text-document-heading', 'surface-table-header'],
  ['text-document', 'surface-canvas'],
  ['text-document', 'surface-table-alternate'],
  ['text-secondary', 'surface-canvas'],
  ['text-secondary', 'surface-chrome'],
  ['text-secondary', 'surface-sidebar-start'],
  ['text-secondary', 'surface-sidebar-end'],
  ['text-body', 'surface-inactive'],
  ['text-secondary', 'accent-soft'],
  ['text-muted', 'surface-chrome'],
  ['text-translation', 'surface-translation'],
  ['text-link', 'surface-canvas'],
  ['accent-on-fill', 'accent-fill'],
  ['accent-on-fill', 'accent-pressed'],
  ['accent-on-soft', 'accent-soft'],
  ['role.selection-text', 'surface-selection'],
  ...['keyword', 'string', 'number', 'function', 'comment', 'markdown'].map((key) => [
    `syntax-${key}`,
    'surface-code',
  ]),
  ...['success', 'warning', 'error', 'info'].map((key) => [
    `status-${key}-text`,
    `status-${key}-surface`,
  ]),
];

const CONTROL_PAIRS = [
  ['scroll-thumb', 'surface-canvas'],
  ['scroll-thumb', 'surface-sidebar-end'],
  ['role.control-border', 'surface-canvas'],
  ['role.control-border', 'surface-chrome'],
  ['role.table-header-divider', 'role.table-header-surface'],
  ['role.focus-ring', 'surface-canvas'],
  ['role.focus-ring', 'surface-chrome'],
  ['role.focus-ring', 'surface-selection'],
];

function luminance(hex) {
  const weights = [0.2126, 0.7152, 0.0722];
  return weights.reduce((sum, weight, index) => {
    const offset = 1 + index * 2;
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return sum + linear * weight;
  }, 0);
}

export function checkContrast(tokens) {
  for (const [theme, palette] of Object.entries(tokens.colors)) {
    const resolve = (role) => {
      const colorRole = role.startsWith('role.') ? tokens.aliases[role.slice(5)]?.slice(6) : role;
      assert(Object.hasOwn(palette, colorRole), `Missing contrast role: ${role}`);
      return luminance(palette[colorRole]);
    };
    for (const [pairs, minimum] of [
      [TEXT_PAIRS, 4.5],
      [CONTROL_PAIRS, 3],
    ]) {
      for (const [foreground, background] of pairs) {
        const first = resolve(foreground);
        const second = resolve(background);
        const ratio = (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
        assert(
          ratio >= minimum,
          `${theme} ${foreground}/${background}: ${ratio.toFixed(2)} < ${minimum}`,
        );
      }
    }
  }
  return TEXT_PAIRS.length + CONTROL_PAIRS.length;
}
