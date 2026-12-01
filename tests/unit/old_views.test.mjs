process.env.TZ = 'Australia/Hobart';
import assert from 'node:assert/strict';
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const O = await import('../../src/store/oldViews.js');
const V = await import('../../src/components/viewingDates.js');
const R = await import('../../src/components/rewatchModeLogic.js');
const M = await import('../../src/store/liveShowMerge.js');
const B = await import('../../src/store/backupMerge.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const yearsOf = (show) => { const d = V.doneDates(show); const c = {}; for (const [k, w] of Object.entries(show.watched || {})) for (const v of V.viewingDates(w, d[k])) { const y = v.at.slice(0, 4); c[y] = (c[y] || 0) + 1; } return c; };
const W = (n, extra = {}) => ({ at: '2024-05-01T10:00:00.000Z', min: 50, n, ...extra });

// ------------------------------------------------------------------ the data helpers
t('addOldView / removeOldView / cleanOldViews: sorted, no duplicates, junk dropped, empty map becomes undefined', () => {
  let m = O.addOldView(undefined, '1x1', '2026-11-02T00:00:00.000Z');
  m = O.addOldView(m, '1x1', '2026-10-01T00:00:00.000Z'); m = O.addOldView(m, '1x1', '2026-10-01T00:00:00.000Z');
  assert.deepEqual(m, { '1x1': ['2026-10-01T00:00:00.000Z', '2026-11-02T00:00:00.000Z'] });
  assert.equal(O.addOldView(m, 'bad key', '2026-10-01T00:00:00.000Z')['bad key'], undefined);
  assert.deepEqual(O.cleanOldViews({ '1x1': ['nope', 5, '2026-10-01T00:00:00.000Z'], __proto__x: [1], '2x2': [] }), { '1x1': ['2026-10-01T00:00:00.000Z'] });
  m = O.removeOldView(m, '1x1', '2026-10-01T00:00:00.000Z'); assert.deepEqual(m, { '1x1': ['2026-11-02T00:00:00.000Z'] });
  assert.equal(O.removeOldView(m, '1x1', '2026-11-02T00:00:00.000Z'), undefined, 'last date removed removes the property');
  assert.equal(O.cleanOldViews('x'), undefined); assert.equal(O.cleanOldViews([]), undefined);
});
t('mergeOldViews: a union per episode; never mutates its inputs', () => {
  const a = { '1x1': ['2026-10-01T00:00:00.000Z'] }; const b = { '1x1': ['2026-10-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z'], '1x2': ['2026-11-03T00:00:00.000Z'] };
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  assert.deepEqual(O.mergeOldViews(a, b), { '1x1': ['2026-10-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z'], '1x2': ['2026-11-03T00:00:00.000Z'] });
  assert.equal(JSON.stringify(a), sa); assert.equal(JSON.stringify(b), sb);
  assert.equal(O.mergeOldViews(undefined, undefined), undefined);
});
t('a very long list keeps the newest VIEWS_MAX dates', () => {
  const list = Array.from({ length: O.VIEWS_MAX + 10 }, (_, i) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString());
  const out = O.cleanOldViews({ '1x1': list })['1x1']; assert.equal(out.length, O.VIEWS_MAX); assert.equal(out[out.length - 1], list[list.length - 1]);
});

// ------------------------------------------------------------------ Boss's bug: a finished rewatch round
const start = () => ({ name: 'Dark', followed: true, seasons: [{ n: 1, count: 2 }], watched: { '1x1': W(1), '1x2': W(1) } });
t('REWATCH MODE: a finished round keeps its dates in the year they happened (they used to jump back to 2024)', () => {
  let s = R.startRewatch(start(), '2026-11-20T10:00:00.000Z');
  s = R.markInRound(s, 1, 1, true, '2026-11-20T10:00:00.000Z'); s = R.markInRound(s, 1, 2, true, '2026-11-21T10:00:00.000Z');
  assert.deepEqual(yearsOf(s), { 2024: 2, 2026: 2 }, 'during the round');
  s = R.endRewatch(s, '2026-11-21T11:00:00.000Z');
  assert.deepEqual(yearsOf(s), { 2024: 2, 2026: 2 }, 'after the round ended: still 2026');
  assert.deepEqual(s.oldViews, { '1x1': ['2026-11-20T10:00:00.000Z'], '1x2': ['2026-11-21T10:00:00.000Z'] });
  assert.equal(s.rewatchLog[0].arch, true); assert.equal(s.watched['1x1'].at, '2024-05-01T10:00:00.000Z', 'the first watch is untouched');
});
t('REWATCH MODE: stopping a round early keeps the episodes already ticked; a round with no ticks adds nothing', () => {
  let s = R.startRewatch(start(), '2026-11-20T10:00:00.000Z'); s = R.markInRound(s, 1, 1, true, '2026-11-20T10:00:00.000Z');
  s = R.endRewatch(s, '2026-11-20T11:00:00.000Z'); assert.deepEqual(yearsOf(s), { 2024: 2, 2026: 1 });
  let e = R.endRewatch(R.startRewatch(start(), '2026-11-20T10:00:00.000Z'), '2026-11-20T11:00:00.000Z');
  assert.ok(!('oldViews' in e)); assert.ok(!('rewatchLog' in e));
});
t('REWATCH MODE: two rounds in different years each stay in their own year', () => {
  let s = R.startRewatch(start(), '2025-03-01T10:00:00.000Z'); s = R.markInRound(s, 1, 1, true, '2025-03-01T10:00:00.000Z'); s = R.endRewatch(s, '2025-03-01T11:00:00.000Z');
  s = R.startRewatch(s, '2026-11-20T10:00:00.000Z'); s = R.markInRound(s, 1, 1, true, '2026-11-20T10:00:00.000Z'); s = R.endRewatch(s, '2026-11-20T11:00:00.000Z');
  assert.equal(s.watched['1x1'].n, 3); assert.deepEqual(yearsOf(s), { 2024: 2, 2025: 1, 2026: 1 }); // 2 first watches + one rewatch in each later year
});

// ------------------------------------------------------------------ the "+1" button
// db.js reads localStorage when it loads, so seed it first.
store.set('watchnext-state-v1', JSON.stringify({ shows: { 'tmdb:1': { followed: true, name: 'Dark', tmdbId: 1, watched: { '1x1': W(1) } }, 'tmdb:2': { followed: true, name: 'Lost', tmdbId: 2, watched: { '1x1': W(1) } } }, movies: [], settings: {} }));
const D2 = await import('../../src/store/db.js');
const show = () => D2.getState().shows['tmdb:1'];
const realNow = Date.now; let clock = Date.parse('2026-10-05T10:00:00.000Z');
globalThis.Date = class extends Date { constructor(...a) { if (a.length === 0) super(clock); else super(...a); } static now() { return clock; } };
t('"+1" three times: every viewing keeps its own date (before, only the newest was kept)', () => {
  D2.logEpisodeRewatch('tmdb:1', 1, 1, 50); clock = Date.parse('2026-10-12T10:00:00.000Z');
  D2.logEpisodeRewatch('tmdb:1', 1, 1, 50); clock = Date.parse('2026-12-01T10:00:00.000Z');
  D2.logEpisodeRewatch('tmdb:1', 1, 1, 50);
  assert.equal(show().watched['1x1'].n, 4);
  assert.deepEqual(show().oldViews, { '1x1': ['2026-10-05T10:00:00.000Z', '2026-10-12T10:00:00.000Z'] });
  assert.equal(show().watched['1x1'].last, '2026-12-01T10:00:00.000Z');
  assert.deepEqual(yearsOf(show()), { 2024: 1, 2026: 3 });
});
t('Undo of the last "+1" puts back the earlier dates exactly (no duplicate left behind)', () => {
  const s = show(); const prev = { ...s.watched['1x1'], n: 3, last: '2026-10-12T10:00:00.000Z' };
  D2.undoEpisodeRewatch('tmdb:1', 1, 1, prev);
  assert.equal(show().watched['1x1'].n, 3); assert.equal(show().watched['1x1'].last, '2026-10-12T10:00:00.000Z');
  assert.deepEqual(show().oldViews, { '1x1': ['2026-10-05T10:00:00.000Z'] });
  assert.deepEqual(yearsOf(show()), { 2024: 1, 2026: 2 });
});
t('Undo of the FIRST "+1" (no earlier date to keep) leaves no oldViews at all', () => {
  const before = { ...D2.getState().shows['tmdb:2'].watched['1x1'] };
  const prev = D2.logEpisodeRewatch('tmdb:2', 1, 1, 50);
  assert.ok(!('oldViews' in D2.getState().shows['tmdb:2']), 'the first +1 only sets `last`');
  D2.undoEpisodeRewatch('tmdb:2', 1, 1, prev);
  assert.deepEqual(D2.getState().shows['tmdb:2'].watched['1x1'], before); assert.ok(!('oldViews' in D2.getState().shows['tmdb:2']));
});
t('no undefined is ever written (Firestore rejects it)', () => { assert.ok(!JSON.stringify(D2.getState()).includes('undefined')); });
globalThis.Date = Object.getPrototypeOf(globalThis.Date); Date.now = realNow;

// ------------------------------------------------------------------ rounds that ended BEFORE this fix (dates lost)
t('OLD finished round: its episodes are counted on the round\'s end date, up to the round\'s size (an estimate)', () => {
  const s = { name: 'Dark', watched: { '1x1': W(2), '1x2': W(2), '1x3': W(1) }, rewatchLog: [{ round: 2, started: '2026-10-20T10:00:00.000Z', finished: '2026-10-25T10:00:00.000Z', eps: 2 }] };
  assert.deepEqual(yearsOf(s), { 2024: 3, 2026: 2 }); // 3 first watches in 2024 + 2 estimated rewatches in 2026
});
t('OLD round estimate never exceeds the episodes\' real counts, and never doubles a viewing that has its own date', () => {
  const s = { name: 'Dark', watched: { '1x1': W(2, { last: '2026-09-01T10:00:00.000Z' }), '1x2': W(2) }, rewatchLog: [{ round: 2, started: '2026-10-20T10:00:00.000Z', finished: '2026-10-25T10:00:00.000Z', eps: 5 }] };
  const c = yearsOf(s); assert.equal(c[2024] + c[2026], 4, 'total viewings = sum of n');
  assert.equal(c[2026], 2, '1x1 keeps its own "+1" date; only 1x2 gets the round date');
});
t('a round that kept its dates (arch) is not estimated again', () => {
  const s = { name: 'Dark', watched: { '1x1': W(2), '1x2': W(3) }, oldViews: { '1x1': ['2026-10-20T10:00:00.000Z'] }, rewatchLog: [{ round: 2, started: 'a', finished: '2026-10-25T10:00:00.000Z', eps: 2, arch: true }] };
  assert.deepEqual(V.doneDates(s), { '1x1': ['2026-10-20T10:00:00.000Z'] });
});
t('bad data is ignored: junk oldViews / rewatchLog never crash or add viewings', () => {
  const s = { name: 'X', watched: { '1x1': W(2) }, oldViews: { '1x1': ['x', 3], '9': 'y' }, rewatchLog: [null, { round: 2, finished: 'x', eps: 3 }, { eps: -1 }] };
  assert.deepEqual(V.doneDates(s), {}); assert.equal(V.viewingDates(s.watched['1x1'], V.doneDates(s)['1x1']).length, 2);
  assert.deepEqual(V.doneDates(null), {}); assert.deepEqual(V.doneDates({ oldViews: 5, rewatchLog: 7 }), {});
});

// ------------------------------------------------------------------ sync and backup merges
t('live cloud update: oldViews are merged both ways (another device\'s dates arrive, this device\'s unsent ones stay)', () => {
  const base = { watched: {}, oldViews: { '1x1': ['2026-10-01T00:00:00.000Z'] } };
  const local = { watched: {}, oldViews: { '1x1': ['2026-10-01T00:00:00.000Z', '2026-10-05T00:00:00.000Z'] } };
  const remote = { watched: {}, oldViews: { '1x1': ['2026-10-01T00:00:00.000Z'], '1x2': ['2026-10-09T00:00:00.000Z'] } };
  assert.deepEqual(M.applyRemoteShow(local, remote, base).oldViews, { '1x1': ['2026-10-01T00:00:00.000Z', '2026-10-05T00:00:00.000Z'], '1x2': ['2026-10-09T00:00:00.000Z'] });
  assert.deepEqual(M.applyRemoteShow({ watched: {} }, remote, { watched: {} }).oldViews, remote.oldViews, 'nothing changed here: the cloud copy stands');
});
t('backup restore: oldViews are a union, cleaned (a file isn\'t trusted), and restoring twice changes nothing', () => {
  const local = { shows: { 'tmdb:1': { followed: true, name: 'Dark', tmdbId: 1, watched: { '1x1': W(2) }, oldViews: { '1x1': ['2026-10-01T00:00:00.000Z'] } } }, movies: [] };
  const back = { shows: { 'tmdb:1': { followed: true, name: 'Dark', tmdbId: 1, watched: { '1x1': W(2) }, oldViews: { '1x1': ['2026-11-01T00:00:00.000Z', 'junk'], bad: ['x'] } } }, movies: [] };
  const r1 = B.mergeBackup(local, back);
  assert.deepEqual(r1.shows['tmdb:1'].oldViews, { '1x1': ['2026-10-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z'] });
  const r2 = B.mergeBackup({ shows: r1.shows, movies: r1.movies }, back); assert.deepEqual(r2.shows['tmdb:1'], r1.shows['tmdb:1']);
  const fresh = B.mergeBackup({ shows: {}, movies: [] }, back); assert.deepEqual(fresh.shows['tmdb:1'].oldViews, { '1x1': ['2026-11-01T00:00:00.000Z'] });
});
console.log(`\n${n} old views tests passed`);
