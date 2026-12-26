// The REAL cloud engine against the in-memory Firestore: at app start, after the sign-in pull,
// only shows that differ from the cloud copy are uploaded (it used to be every show, ~260 writes
// per start; handover section 12, limit 4).
//   node tests/unit/cloud_start_uploads.test.mjs
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./fakes/hooks.mjs', import.meta.url);

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const handlers = {};
globalThis.document = { visibilityState: 'visible', addEventListener: (type, f) => { handlers[type] = f; }, removeEventListener: () => {} };
globalThis.window = { addEventListener: () => {}, removeEventListener: () => {} };

const T0 = '2026-11-01T10:00:00.000Z';
const eps = (...nums) => Object.fromEntries(nums.map((e) => [`1x${e}`, { at: T0, min: 45, n: 1 }]));
const show = (id, name, watched) => ({ tmdbId: id, name, followed: true, watched });
const SAME = show(1, 'Same', eps(1, 2));
mem.set('watchnext-state-v1', JSON.stringify({
  shows: { 'tmdb:1': SAME, 'tmdb:2': show(2, 'Ticked here', eps(1, 2, 3)), 'tmdb:3': show(3, 'Only here', eps(1)) },
  movies: [], goals: {}, hidden: {}, settings: {},
}));
await import('./fakes/firestore.mjs');
const FS = globalThis.__fs;
FS.docs.set('users/u1/shows/tmdb:1', SAME);
FS.docs.set('users/u1/shows/tmdb:2', show(2, 'Ticked here', eps(1, 2)));
FS.docs.set('users/u1/shows/tmdb:4', show(4, 'Only in the cloud', eps(1)));

await import('../../src/store/db.js');
const E = await import('../../src/store/cloudEngine.js');

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok  -', name); };
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const flushNow = async () => { document.visibilityState = 'hidden'; handlers.visibilitychange(); document.visibilityState = 'visible'; await settle(); };
const showSets = (from) => FS.writes.slice(from).filter(([op, p]) => (op === 'set' || op === 'update') && p.startsWith('users/u1/shows/')).map(([, p]) => p.split('/').pop()).sort();
const start = async () => { const from = FS.writes.length; globalThis.__auth.emit({ uid: 'u1', email: 'a@x.co' }); await settle(); await flushNow(); return showSets(from); };
const stop = async () => { globalThis.__auth.emit(null); await settle(); };

E.initCloudSyncEngine(() => {});

await t('first start: only the show ticked here and the show only here go up', async () => {
  assert.deepEqual(await start(), ['tmdb:2', 'tmdb:3']);
  assert.deepEqual(Object.keys(FS.docs.get('users/u1/shows/tmdb:2').watched).sort(), ['1x1', '1x2', '1x3']);
});

await t('next start with nothing changed: no show uploads at all', async () => {
  await stop();
  assert.deepEqual(await start(), []);
});

await t('a show changed on the other device while closed: merged here, nothing to send back', async () => {
  await stop();
  FS.docs.set('users/u1/shows/tmdb:1', show(1, 'Same', eps(1, 2, 3)));
  assert.deepEqual(await start(), []);
});

await t('after seeing a wipe, shows without that wipe stamp are uploaded once to get it', async () => {
  await stop();
  mem.set('watchnext-sync-v1', JSON.stringify({ uid: 'u1', seenWipeAt: '2026-11-05T00:00:00.000Z' }));
  assert.deepEqual(await start(), ['tmdb:1', 'tmdb:2', 'tmdb:3', 'tmdb:4']);
  assert.equal(FS.docs.get('users/u1/shows/tmdb:1')._wipeAt, '2026-11-05T00:00:00.000Z');
  await stop();
  assert.deepEqual(await start(), [], 'stamped now: nothing the time after');
});

await stop();
console.log(`\n${n} cloud start upload tests passed`);
process.exit(0);
