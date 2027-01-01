// "Pin a show": the pinned show is first in Continue watching; only one show is pinned.
//   node tests/unit/pin.test.mjs
import assert from 'node:assert/strict';

// db.js needs a localStorage (it loads the saved state when imported).
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
const { buildUpNext } = await import('../../src/components/upnextLogic.js');
const db = await import('../../src/store/db.js');

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const show = (name, extra) => ({ name, followed: true, totalEpisodes: 4, seasons: [{ n: 1, count: 4 }], watched: { '1x1': { at: extra.at } }, ...extra });
const h = { watchedCount: (s) => Object.keys(s.watched).length, lastWatchDate: (s) => s.at };

t('pinned first, then favourites, then most recent', () => {
  const r = buildUpNext([
    ['new', show('New', { at: '2027-01-01' })],
    ['fav', show('Fav', { at: '2026-01-01', favourite: true })],
    ['pin', show('Pin', { at: '2025-01-01', pinnedAt: '2027-01-02T00:00:00Z' })],
  ], '2027-01-02', h);
  assert.deepEqual(r.cont.map((c) => c.id), ['pin', 'fav', 'new']);
});
t('pinning a show unpins the one pinned before; unpin clears it', () => {
  db.update((s) => { s.shows = { a: show('A', { at: '2026' }), b: show('B', { at: '2026' }) }; });
  db.setShowPinned('a', true);
  assert.ok(db.getState().shows.a.pinnedAt);
  db.setShowPinned('b', true);
  assert.equal(db.getState().shows.a.pinnedAt, null);
  assert.ok(db.getState().shows.b.pinnedAt);
  db.setShowPinned('b', false);
  assert.equal(db.getState().shows.b.pinnedAt, null);
  db.setShowPinned('missing', true);
  assert.equal(db.getState().shows.a.pinnedAt, null);
});

console.log(`\n${n} pin tests passed`);
