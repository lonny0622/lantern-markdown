import assert from 'node:assert/strict';

const ROLE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const STEP = /^[1-9]\d*$/;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const FONT_NAME = /^-?[a-z][a-z0-9 -]*$/i;
const THEMES = ['light', 'dark'];

function entriesIn(group, pattern, path) {
  assert(group && typeof group === 'object' && !Array.isArray(group), `${path} must be an object`);
  const entries = Object.entries(group);
  assert(entries.length > 0, `${path} may not be empty`);
  for (const [key] of entries) assert(pattern.test(key), `Invalid ${path} key: ${key}`);
  return entries;
}

function checkThemeKeys(group, path) {
  assert.deepEqual(Object.keys(group).sort(), ['dark', 'light'], `${path} must define both themes`);
  assert.deepEqual(
    Object.keys(group.light).sort(),
    Object.keys(group.dark).sort(),
    `${path} roles must match across themes`,
  );
}

export function validateTokens(tokens) {
  assert.equal(tokens.schemaVersion, 1, 'Unsupported design token schema version');
  checkThemeKeys(tokens.colors, 'colors');
  checkThemeKeys(tokens.elevation, 'elevation');

  for (const theme of THEMES) {
    for (const [role, value] of entriesIn(tokens.colors[theme], ROLE, `colors.${theme}`)) {
      assert(typeof value === 'string' && HEX_COLOR.test(value), `Invalid color: ${theme}.${role}`);
    }
    for (const [role, value] of entriesIn(tokens.elevation[theme], ROLE, `elevation.${theme}`)) {
      assert(
        typeof value === 'string' && /^[a-z0-9\s,.()%/-]+$/i.test(value) && !/[\r\n]/.test(value),
        `Invalid shadow: ${theme}.${role}`,
      );
      const colorReferences = value.matchAll(/var\(--ln-color-([a-z0-9-]+)\)/g);
      for (const [, colorRole] of colorReferences) {
        assert(
          Object.hasOwn(tokens.colors[theme], colorRole),
          `Unknown shadow color: ${colorRole}`,
        );
      }
      assert(
        !value.replace(/var\(--ln-color-[a-z0-9-]+\)/g, '').includes('var('),
        'Invalid shadow reference',
      );
    }
  }

  for (const [role, fonts] of entriesIn(tokens.fontFamily, ROLE, 'fontFamily')) {
    assert(Array.isArray(fonts) && fonts.length > 0, `Missing fonts for ${role}`);
    assert(
      fonts.every((font) => typeof font === 'string' && FONT_NAME.test(font)),
      `Invalid font in ${role}`,
    );
  }
  for (const [role, value] of entriesIn(tokens.typography, ROLE, 'typography')) {
    assert(Object.hasOwn(tokens.fontFamily, value.family), `Unknown font family for ${role}`);
    assert(Number.isFinite(value.sizePx) && value.sizePx > 0, `Invalid font size for ${role}`);
    assert(
      Number.isFinite(value.lineHeight) && value.lineHeight > 0,
      `Invalid line height for ${role}`,
    );
    for (const weight of [value.weight, value.emphasisWeight ?? value.weight]) {
      assert(
        Number.isInteger(weight) && weight >= 100 && weight <= 900,
        `Invalid weight for ${role}`,
      );
    }
    assert(Number.isFinite(value.letterSpacingEm ?? 0), `Invalid letter spacing for ${role}`);
  }

  for (const group of ['spacePx', 'radiusPx', 'layoutPx']) {
    const pattern = group === 'spacePx' ? STEP : ROLE;
    for (const [key, value] of entriesIn(tokens[group], pattern, group)) {
      assert(Number.isFinite(value) && value > 0, `Invalid CSS pixel value: ${group}.${key}`);
    }
  }

  for (const [key, value] of entriesIn(tokens.motionMs, ROLE, 'motionMs')) {
    assert(Number.isInteger(value) && value > 0, `Invalid motion duration: ${key}`);
  }

  for (const [role, target] of entriesIn(tokens.aliases, ROLE, 'aliases')) {
    const [, colorRole] =
      typeof target === 'string' ? (/^color\.([a-z0-9-]+)$/.exec(target) ?? []) : [];
    assert(colorRole && Object.hasOwn(tokens.colors.light, colorRole), `Invalid alias: ${role}`);
  }
}
