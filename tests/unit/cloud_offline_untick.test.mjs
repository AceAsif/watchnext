// An episode un-ticked on THIS device while offline must stay un-ticked after the app restarts
// (handover section 12, limit 1). Pure checks, then the REAL cloud engine against the in-memory Firestore.
//   node tests/unit/cloud_offline_untick.test.mjs
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./fakes/hooks.mjs', import.meta.url);
import { mergeWatchedOnPull, untickedSince } from '../../src/store/liveShowMerge.js';

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok  -', name); };
const T0 = '2026-11-01T10:00:00.000Z';
const T1 = '2026-11-02T10:00:00.000Z';
const ep = (at = T0) => ({ at, min: 45, n: 1 });

// ---------------------------------------------------------------- pure
await t('untickedSince: episodes the cloud copy has and this device no longer has', () => {
  assert.deepEqual(untickedSince({ watched: { a: ep(), b: ep() } }, { watched: { a: ep(), c: ep() } }), { b: ep() });
  assert.deepEqual(untickedSince(undefined, { watched: {} }), {});
});
await t('pull: an episode un-ticked here (same value in the cloud) is not brought back', () => {
  assert.deepEqual(Object.keys(mergeWatchedOnPull({ a: ep(), b: ep() }, { a: ep() }, ['a', 'b'], { b: ep() })), ['a']);
});
await t('pull: ticked again on another device (cloud value differs) wins over the un-tick', () => {
  assert.deepEqual(Object.keys(mergeWatchedOnPull({ a: ep(), b: ep(T1) }, { a: ep() }, ['a', 'b'], { b: ep() })).sort(), ['a', 'b']);
});
await t('pull: no un-tick list = the old behaviour (the cloud episode comes back)', () => {
  assert.deepEqual(Object.keys(mergeWatchedOnPull({ a: ep(), b: ep() }, { a: ep() }, ['a', 'b'])).sort(), ['a', 'b']);
});

// ---------------------------------------------------------------- engine
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const handlers = {};
globalThis.document = { visibilityState: 'visible', addEventListener: (type, f) => { handlers[type] = f; }, removeEventListener: () => {} };
globalThis.window = { addEventListener: () => {}, removeEventListener: () => {} };

const eps = (...nums) => Object.fromEntries(nums.map((e) => [`9x${e}`, ep()]));
const show = (watched) => ({ tmdbId: 1, name: 'Suits', followed: true, watched });
mem.set('watchnext-state-v1', JSON.stringify({ shows: { 'tmdb:1': show(eps(1, 2, 3, 4, 5)) }, movies: [], goals: {}, hidden: {}, settings: {} }));
await import('./fakes/firestore.mjs');
const FS = globalThis.__fs;
const PATH = 'users/u1/shows/tmdb:1';
FS.docs.set(PATH, show(eps(1, 2, 3, 4, 5)));
FS.initialCollectionSnapshot = true;

const D = await import('../../src/store/db.js');
const E = await import('../../src/store/cloudEngine.js');

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const flushNow = async () => { document.visibilityState = 'hidden'; handlers.visibilitychange(); document.visibilityState = 'visible'; await settle(); };
const local = () => Object.keys(D.getState().shows['tmdb:1'].watched).sort();
const cloud = () => Object.keys(FS.docs.get(PATH).watched).sort();
const keys = (...nums) => nums.map((e) => `9x${e}`).sort();
const list = () => JSON.parse(mem.get('watchnext-unticks-v1') || 'null');
const signIn = async (uid = 'u1') => { globalThis.__auth.emit({ uid, email: 'a@x.co' }); await settle(); };
// App closed and opened again: the sign-out keeps localStorage; queued uploads (memory) are lost.
const restart = async () => { globalThis.__auth.emit(null); await settle(); D.takeDirty(); await signIn(); };
const quiet = async (fn) => { const o = console.error; console.error = () => {}; try { await fn(); } finally { console.error = o; } };

E.initCloudSyncEngine(() => {});
await signIn();
await flushNow();

await t('start: this device and the cloud agree', async () => {
  assert.deepEqual(local(), keys(1, 2, 3, 4, 5));
  assert.deepEqual(cloud(), keys(1, 2, 3, 4, 5));
  assert.equal(list(), null, 'no un-tick list when nothing is waiting');
});

await t('THE BUG: un-tick offline, restart: the episode stays un-ticked and the un-tick reaches the cloud', async () => {
  D.markEpisode('tmdb:1', 9, 3, 45, false);
  FS.failNextCommit = true;
  await quiet(flushNow); // offline: the upload fails
  assert.ok(cloud().includes('9x3'), 'the cloud still has S9E3');
  assert.deepEqual(Object.keys(list().u1['tmdb:1']), ['9x3'], 'the un-tick is saved on the device');
  await restart();
  assert.deepEqual(local(), keys(1, 2, 4, 5), 'S9E3 did not come back');
  await flushNow();
  assert.deepEqual(cloud(), keys(1, 2, 4, 5), 'and the cloud lost it too');
  assert.equal(list(), null, 'the list is cleared once the upload lands');
});

await t('un-tick offline, ticked again on the other device before restart: the newer tick wins', async () => {
  D.markEpisode('tmdb:1', 9, 4, 45, false);
  FS.failNextCommit = true;
  await quiet(flushNow);
  globalThis.__auth.emit(null); await settle(); D.takeDirty();
  FS.docs.set(PATH, { ...FS.docs.get(PATH), watched: { ...FS.docs.get(PATH).watched, '9x4': ep(T1) } }); // computer: re-ticked
  await signIn();
  await flushNow();
  assert.ok(local().includes('9x4'), 'S9E4 is ticked again here');
  assert.equal(D.getState().shows['tmdb:1'].watched['9x4'].at, T1);
  assert.ok(cloud().includes('9x4'));
  assert.equal(list(), null);
});

await t('another account signing in on this device never uses the list', async () => {
  D.markEpisode('tmdb:1', 9, 5, 45, false);
  FS.failNextCommit = true;
  await quiet(flushNow);
  globalThis.__auth.emit(null); await settle(); D.takeDirty();
  assert.ok(list().u1, 'kept after sign-out');
  FS.docs.set('users/u2/shows/tmdb:1', show(eps(5)));
  await signIn('u2');
  assert.ok(list().u1, 'u1\'s list is untouched by u2');
  assert.equal(list().u2, undefined);
  globalThis.__auth.emit(null); await settle(); D.takeDirty();
});

console.log(`\n${n} offline untick tests passed`);
process.exit(0);
