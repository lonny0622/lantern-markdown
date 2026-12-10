import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInstance } from 'i18next';

const catalogs = new Map(
  ['zh-CN', 'en'].map((locale) => [
    locale,
    JSON.parse(
      readFileSync(new URL(`../src/i18n/locales/${locale}.json`, import.meta.url), 'utf8'),
    ),
  ]),
);

function flatten(catalog) {
  return new Map(
    Object.entries(catalog).flatMap(([domain, texts]) =>
      Object.entries(texts).map(([key, text]) => [`${domain}.${key}`, text]),
    ),
  );
}

function parameters(text) {
  return [...text.matchAll(/\{\{\s*(\w+)(?:\s*,[^}]+)?\}\}/g)].map((match) => match[1]).sort();
}

const chinese = flatten(catalogs.get('zh-CN'));
const english = flatten(catalogs.get('en'));
assert.deepEqual(
  [...chinese.keys()].sort(),
  [...english.keys()].sort(),
  'Catalog keys must match.',
);
for (const [key, text] of chinese) {
  const counterpart = english.get(key);
  assert.ok(text.trim() && counterpart.trim(), `Empty translation: ${key}`);
  assert.deepEqual(parameters(text), parameters(counterpart), `Interpolation mismatch: ${key}`);
}

const i18n = createInstance();
await i18n.init({
  resources: Object.fromEntries(
    [...catalogs].map(([locale, translation]) => [locale, { translation }]),
  ),
  lng: 'en',
  fallbackLng: false,
});
assert.equal(
  i18n.t('workspace.checkpointPartial', { names: ['One.md', 'Two.md'] }),
  'Drafts not included in the latest restore point: One.md and Two.md. The other tabs were saved.',
);
console.log(`Locale catalogs passed: ${chinese.size} keys each.`);
