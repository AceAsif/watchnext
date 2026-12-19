// When the browser refuses to save the library (storage full), the person is told once, not silently
// left with changes that vanish on reload. The warning comes back only after a save has worked again.
//   node tests/unit/storage_full.test.mjs
import assert from 'node:assert/strict';

const mem = new Map();
let full = false;
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { if (full && k === 'watchnext-state-v1') { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } mem.set(k, String(v)); },
  removeItem: (k) => mem.delete(k),
};
console.error = () => {}; // the engine logs the failure too; keep the test output clean

const D = await import('../../src/store/db.js');
const { getDialogs, resetDialogs } = await import('../../src/components/appDialogs.js');
const warnings = () => getDialogs().notices.filter((x) => x.text === D.SAVE_FAILED_TEXT);
const change = (name) => D.update((s) => { s.shows['tmdb:1'] = { tmdbId: 1, name, watched: {} }; });

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };

t('a normal save shows no warning', () => { change('A'); assert.equal(warnings().length, 0); });
t('a failed save shows one error warning that stays 20 s', () => {
  full = true; change('B');
  assert.equal(warnings().length, 1);
  assert.equal(warnings()[0].kind, 'err');
  assert.equal(warnings()[0].ms, 20000);
});
t('more failed saves do not stack or repeat the warning', () => { resetDialogs(); change('C'); change('D'); assert.equal(warnings().length, 0); });
t('the change is still in memory (the app keeps working)', () => assert.equal(D.getState().shows['tmdb:1'].name, 'D'));
t('after a save works again, a later failure warns again', () => {
  full = false; change('E'); assert.equal(JSON.parse(mem.get('watchnext-state-v1')).shows['tmdb:1'].name, 'E');
  full = true; change('F'); assert.equal(warnings().length, 1);
});
console.log(`\n${n} storage full tests passed`);
