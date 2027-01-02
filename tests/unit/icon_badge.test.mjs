// App icon badge: episodes airing today.
//   node tests/unit/icon_badge.test.mjs
import assert from 'node:assert/strict';
import { airingToday, setIconBadge } from '../../src/components/iconBadgeLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };

t('counts only episodes airing today', () => {
  assert.equal(airingToday([{ date: '2027-01-02' }, { date: '2027-01-02' }, { date: '2027-01-03' }], '2027-01-02'), 2);
  assert.equal(airingToday(null, '2027-01-02'), 0);
});
t('sets the number, clears for 0, and is safe without the API', () => {
  const calls = [];
  const nav = { setAppBadge: (x) => { calls.push(['set', x]); return Promise.reject(new Error('no')); }, clearAppBadge: () => { calls.push(['clear']); } };
  assert.equal(setIconBadge(nav, 3), true);
  assert.equal(setIconBadge(nav, 0), true);
  assert.deepEqual(calls, [['set', 3], ['clear']]);
  assert.equal(setIconBadge({}, 2), false);
  assert.equal(setIconBadge(undefined, 2), false);
  assert.equal(setIconBadge({ setAppBadge: () => { throw new Error('x'); } }, 2), false);
});

console.log(`\n${n} icon badge tests passed`);
