// Appearance (Settings): which look to draw for each choice, and the stored value is cleaned.
//   node tests/unit/theme.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveTheme, cleanTheme, THEMES, BAR_COLOR } from '../../src/components/theme.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
t('Dark and Light are what they say, whatever the device prefers', () => {
  for (const p of [true, false]) { assert.equal(resolveTheme('dark', p), 'dark'); assert.equal(resolveTheme('light', p), 'light'); }
});
t('Match my device follows the device', () => { assert.equal(resolveTheme('system', true), 'light'); assert.equal(resolveTheme('system', false), 'dark'); });
t('nothing saved, or something odd saved, means Dark (the look before this setting existed)', () => {
  for (const v of [null, undefined, '', 'blue', 'LIGHT', 1]) { assert.equal(cleanTheme(v), 'dark'); assert.equal(resolveTheme(v, true), 'dark'); }
});
t('three choices in the menu, and a browser bar colour for each look', () => {
  assert.deepEqual(THEMES.map((x) => x.label), ['Dark', 'Light', 'Match my device']);
  assert.equal(BAR_COLOR.dark, '#0d1015'); assert.equal(BAR_COLOR.light, '#f4f6f9');
});
t('index.html sets the theme before the first paint with the same key', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.match(html, /watchnext-theme-v1/); assert.match(html, /#f4f6f9/); assert.match(html, /prefers-color-scheme: light/);
});
console.log(`\n${n} theme tests passed`);
