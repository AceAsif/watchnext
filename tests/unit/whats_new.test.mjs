// "What's new" sheet: once after an update.
//   node tests/unit/whats_new.test.mjs
import assert from 'node:assert/strict';
import { whatsNewOnStart, WHATS_NEW, WHATS_NEW_KEY } from '../../src/components/whatsNewLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const mem = (init) => { const m = new Map(init ? [[WHATS_NEW_KEY, init]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

t('a device that saw an older list sees the new one once', () => {
  const s = mem('2026-06');
  assert.equal(whatsNewOnStart(s), true);
  assert.equal(s.m.get(WHATS_NEW_KEY), WHATS_NEW.id);
  assert.equal(whatsNewOnStart(s), false);
});
t('a device that never saw one is marked as seen, no sheet', () => {
  const s = mem();
  assert.equal(whatsNewOnStart(s), false);
  assert.equal(s.m.get(WHATS_NEW_KEY), WHATS_NEW.id);
});
t('blocked storage never throws', () => {
  const bad = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
  assert.equal(whatsNewOnStart(bad), false);
  assert.ok(WHATS_NEW.items.length > 0 && WHATS_NEW.items.length <= 6);
});

console.log(`\n${n} whats new tests passed`);
