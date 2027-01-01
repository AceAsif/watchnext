// "Still watching?" on Up Next: shows not touched for 60+ days.
//   node tests/unit/stale.test.mjs
import assert from 'node:assert/strict';
process.env.TZ = 'Australia/Hobart';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const L = await import('../../src/components/staleLogic.js');

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const row = (id, name, last, rewatch = false) => ({ id, show: { name, last }, rewatch });
const lw = (s) => s.last;
const cont = [
  row('a', 'Recent', '2026-12-20T10:00:00.000Z'),
  row('b', 'Old', '2026-10-01T10:00:00.000Z'),
  row('c', 'Older', '2026-06-01T10:00:00.000Z'),
  row('d', 'Rewatching', '2026-01-01T10:00:00.000Z', true),
  row('e', 'No date', ''),
];

t('60+ days, longest first; recent, rewatch and undated rows are left out', () => {
  assert.deepEqual(L.staleShows(cont, '2027-01-01', lw).map((x) => [x.id, x.days]), [['c', 214], ['b', 92]]);
});
t('exactly 59 days is not stale, 60 is', () => {
  assert.equal(L.staleShows([row('x', 'X', '2026-11-03T01:00:00.000Z')], '2027-01-01', lw).length, 0);
  assert.equal(L.staleShows([row('x', 'X', '2026-11-02T01:00:00.000Z')], '2027-01-01', lw).length, 1);
});
t('Keep hides a show for another 60 days, then it can come back', () => {
  const kept = L.keepShow('c', '2027-01-01');
  assert.deepEqual(L.readKept(), { c: '2027-01-01' });
  assert.deepEqual(L.staleShows(cont, '2027-01-01', lw, kept).map((x) => x.id), ['b']);
  assert.deepEqual(L.staleShows(cont, '2027-03-02', lw, kept).map((x) => x.id), ['c', 'b', 'a']);   // 'a' is 72 days old by then
});
t('max 3 rows and a bad date gives nothing', () => {
  const many = Array.from({ length: 5 }, (_, i) => row('m' + i, 'M' + i, '2026-01-01T10:00:00.000Z'));
  assert.equal(L.staleShows(many, '2027-01-01', lw).length, 3);
  assert.deepEqual(L.staleShows(cont, 'bad', lw), []);
});

t('Keep drops old Keep entries (60+ days) and bad ones, keeps recent ones', () => {
  localStorage.setItem(L.KEPT_KEY, JSON.stringify({ old: '2026-10-01', recent: '2026-12-20', bad: 'x' }));
  assert.deepEqual(L.keepShow('new', '2027-01-01'), { recent: '2026-12-20', new: '2027-01-01' });
  assert.deepEqual(L.readKept(), { recent: '2026-12-20', new: '2027-01-01' });
});

console.log(`\n${n} stale tests passed`);
