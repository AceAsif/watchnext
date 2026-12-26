// Uploads send only what changed (handover section 12, limit 2): two devices ticking the same show
// within one 2.5 s upload window must not lose a tick. Pure showPatch checks, then the REAL cloud
// engine against the in-memory Firestore.
//   node tests/unit/cloud_patch_writes.test.mjs
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./fakes/hooks.mjs', import.meta.url);
import { showPatch } from '../../src/store/showPatch.js';

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok  -', name); };
const DEL = { del: true };

// ---------------------------------------------------------------- pure
await t('showPatch: no base means a whole-show write', () => {
  assert.equal(showPatch(undefined, { a: 1 }, DEL), null);
});
await t('showPatch: nothing changed gives an empty patch', () => {
  assert.deepEqual(showPatch({ a: 1, watched: { '1x1': { at: 'x' } } }, { watched: { '1x1': { at: 'x' } }, a: 1 }, DEL), {});
});
await t('showPatch: a tick and an un-tick are single episode paths', () => {
  const base = { watched: { '1x1': { at: 'a' }, '1x2': { at: 'b' } } };
  const show = { watched: { '1x1': { at: 'a' }, '1x3': { at: 'c' } } };
  assert.deepEqual(showPatch(base, show, DEL), { 'watched.1x2': DEL, 'watched.1x3': { at: 'c' } });
});
await t('showPatch: notes and episode ratings per episode, other fields whole, removed fields deleted', () => {
  const base = { rating: 3, platform: 'Stan', upcoming: [1], notes: { '1x1': { text: 'a' } }, epRatings: { '1x1': 4 } };
  const show = { rating: 4, upcoming: [1, 2], notes: { '1x1': { text: 'a' }, '1x2': { text: 'b' } }, epRatings: {} };
  assert.deepEqual(showPatch(base, show, DEL), {
    rating: 4, platform: DEL, upcoming: [1, 2], 'notes.1x2': { text: 'b' }, 'epRatings.1x1': DEL,
  });
});
await t('showPatch: a key that is not safe in a field path writes that field whole, or the whole show', () => {
  assert.deepEqual(showPatch({ watched: {} }, { watched: { 'a.b': 1 } }, DEL), { watched: { 'a.b': 1 } });
  assert.equal(showPatch({}, { 'odd.name': 1 }, DEL), null);
  assert.equal(showPatch({}, { __x__: 1 }, DEL), null);
});
await t('showPatch: watched missing on one side is written whole', () => {
  assert.deepEqual(showPatch({}, { watched: { '1x1': 1 } }, DEL), { watched: { '1x1': 1 } });
  assert.deepEqual(showPatch({ watched: { '1x1': 1 } }, {}, DEL), { watched: DEL });
});

// ---------------------------------------------------------------- engine
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const handlers = {};
globalThis.document = { visibilityState: 'visible', addEventListener: (type, f) => { handlers[type] = f; }, removeEventListener: () => {} };
globalThis.window = { addEventListener: () => {}, removeEventListener: () => {} };

const T0 = '2026-11-01T10:00:00.000Z';
const eps = (...nums) => Object.fromEntries(nums.map((e) => [`9x${e}`, { at: T0, min: 45, n: 1 }]));
const show = (watched, extra = {}) => ({ tmdbId: 1, name: 'Suits', followed: true, watched, ...extra });
mem.set('watchnext-state-v1', JSON.stringify({ shows: { 'tmdb:1': show(eps(1, 2, 3)) }, movies: [], goals: {}, hidden: {}, settings: {} }));
await import('./fakes/firestore.mjs');
const FS = globalThis.__fs;
const PATH = 'users/u1/shows/tmdb:1';
FS.docs.set(PATH, show(eps(1, 2, 3)));
FS.initialCollectionSnapshot = true;

const D = await import('../../src/store/db.js');
const E = await import('../../src/store/cloudEngine.js');

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const flushNow = async () => { document.visibilityState = 'hidden'; handlers.visibilitychange(); document.visibilityState = 'visible'; await settle(); };
const local = () => Object.keys(D.getState().shows['tmdb:1'].watched).sort();
const cloud = () => Object.keys(FS.docs.get(PATH).watched).sort();
const keys = (...nums) => nums.map((e) => `9x${e}`).sort();
const lastWrite = () => FS.writes.filter(([, p]) => p === PATH).pop();
const lastPatch = () => FS.patches.filter(([p]) => p === PATH).pop()[1];

E.initCloudSyncEngine(() => {});
globalThis.__auth.emit({ uid: 'u1', email: 'a@x.co' });
await settle();
await flushNow();

await t('start: this device and the cloud agree', async () => {
  assert.deepEqual(local(), keys(1, 2, 3));
  assert.deepEqual(cloud(), keys(1, 2, 3));
});

await t('THE BUG: two devices tick the same show at once, both ticks stay', async () => {
  D.markEpisode('tmdb:1', 9, 4, 45); // tick S9E4 here, not uploaded yet
  // The other device's upload of S9E5 lands in the cloud, but its snapshot has not reached us yet.
  FS.docs.set(PATH, show(eps(1, 2, 3, 5)));
  await flushNow(); // our upload: before, a whole-show write here erased S9E5
  assert.deepEqual(cloud(), keys(1, 2, 3, 4, 5), 'the cloud keeps both ticks');
  assert.equal(lastWrite()[0], 'update');
  assert.deepEqual(Object.keys(lastPatch()), ['watched.9x4'], 'only the new episode was sent');
  FS.remoteSet(PATH, FS.docs.get(PATH)); // now the snapshot arrives
  await settle();
  assert.deepEqual(local(), keys(1, 2, 3, 4, 5));
});

await t('an un-tick deletes just that episode in the cloud', async () => {
  D.markEpisode('tmdb:1', 9, 2, 45, false);
  FS.docs.set(PATH, { ...FS.docs.get(PATH), watched: { ...FS.docs.get(PATH).watched, ...eps(6) } }); // other device's S9E6, not seen here yet
  await flushNow();
  assert.deepEqual(cloud(), keys(1, 3, 4, 5, 6));
  assert.deepEqual(Object.keys(lastPatch()), ['watched.9x2']);
});

await t('a changed field (rating) goes up alone, the episodes are not resent', async () => {
  FS.remoteSet(PATH, FS.docs.get(PATH));
  await settle();
  D.update((s) => { s.shows['tmdb:1'] = { ...s.shows['tmdb:1'], rating: 8 }; });
  D.markShowDirty('tmdb:1');
  await flushNow();
  assert.deepEqual(lastPatch(), { rating: 8 });
  assert.equal(FS.docs.get(PATH).rating, 8);
});

await t('a show the cloud does not have yet is written whole', async () => {
  D.update((s) => { s.shows['tmdb:2'] = { tmdbId: 2, name: 'New', followed: true, watched: eps(1) }; });
  D.markShowDirty('tmdb:2');
  await flushNow();
  assert.equal(FS.writes.filter(([, p]) => p === 'users/u1/shows/tmdb:2').pop()[0], 'set');
  assert.equal(FS.docs.get('users/u1/shows/tmdb:2').name, 'New');
});

await t('a failed upload is retried as the whole show, then patches again', async () => {
  D.markEpisode('tmdb:1', 9, 7, 45);
  FS.failNextCommit = true;
  await flushNow();
  assert.ok(!cloud().includes('9x7'), 'the failed upload wrote nothing');
  await flushNow();
  assert.equal(lastWrite()[0], 'set', 'retry = whole show');
  assert.ok(cloud().includes('9x7'));
  D.markEpisode('tmdb:1', 9, 8, 45);
  await flushNow();
  assert.equal(lastWrite()[0], 'update', 'after a good upload, patches again');
});

await t('a show deleted in the cloud: the update fails, the retry writes it whole (no endless failures)', async () => {
  D.markEpisode('tmdb:1', 9, 9, 45);
  FS.docs.delete(PATH); // gone in the cloud, the delete has not reached us yet
  await flushNow();
  assert.equal(FS.docs.has(PATH), false);
  await flushNow();
  assert.equal(FS.docs.has(PATH), true);
});

await t('tick then un-tick before the upload sends nothing for that show', async () => {
  FS.remoteSet(PATH, FS.docs.get(PATH));
  await settle();
  const before = FS.writes.length;
  D.markEpisode('tmdb:1', 9, 10, 45);
  D.markEpisode('tmdb:1', 9, 10, 45, false);
  await flushNow();
  assert.equal(FS.writes.slice(before).filter(([, p]) => p === PATH).length, 0);
});

globalThis.__auth.emit(null);
console.log(`\n${n} patch write tests passed`);
process.exit(0);
