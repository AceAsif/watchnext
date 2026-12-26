// The REAL cloud engine against the in-memory Firestore: nothing is uploaded until the sign-in
// pull has merged the cloud's copy, so a slow or failed pull can't write this device's older copy
// over ticks made on the other device (handover section 12, limit 3).
//   node tests/unit/cloud_pull_first.test.mjs
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./fakes/hooks.mjs', import.meta.url);

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const handlers = {};
globalThis.document = { visibilityState: 'visible', addEventListener: (type, f) => { handlers[type] = f; }, removeEventListener: () => {} };
globalThis.window = { addEventListener: () => {}, removeEventListener: () => {} };

const T0 = '2026-11-01T10:00:00.000Z';
const eps = (...nums) => Object.fromEntries(nums.map((e) => [`9x${e}`, { at: T0, min: 45, n: 1 }]));
const show = (watched) => ({ tmdbId: 1, name: 'Suits', followed: true, watched });
// This device has S9E1-7 plus S9E8 ticked offline; the cloud has S9E1-7 plus S9E9 from the computer.
mem.set('watchnext-state-v1', JSON.stringify({ shows: { 'tmdb:1': show(eps(1, 2, 3, 4, 5, 6, 7, 8)) }, movies: [], goals: {}, hidden: {}, settings: {} }));
await import('./fakes/firestore.mjs');
const FS = globalThis.__fs;
const PATH = 'users/u1/shows/tmdb:1';
FS.docs.set(PATH, show(eps(1, 2, 3, 4, 5, 6, 7, 9)));

const D = await import('../../src/store/db.js');
const E = await import('../../src/store/cloudEngine.js');

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok  -', name); };
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const flushNow = async () => { document.visibilityState = 'hidden'; handlers.visibilitychange(); document.visibilityState = 'visible'; await settle(); };
const cloud = () => Object.keys(FS.docs.get(PATH).watched).sort();
const local = () => Object.keys(D.getState().shows['tmdb:1'].watched).sort();
const keys = (...nums) => nums.map((e) => `9x${e}`).sort();
const showWrites = () => FS.writes.filter(([op, p]) => (op === 'set' || op === 'update') && p === PATH).length;

let release;
FS.holdGetDocs = new Promise((r) => { release = r; });
E.initCloudSyncEngine(() => {});
globalThis.__auth.emit({ uid: 'u1', email: 'a@x.co' });
await settle();

await t('while the sign-in pull is still running, a flush uploads nothing', async () => {
  D.markEpisode('tmdb:1', 9, 10, 45); // a tick made during the pull
  await flushNow();
  assert.equal(showWrites(), 0);
  assert.deepEqual(cloud(), keys(1, 2, 3, 4, 5, 6, 7, 9), "the computer's S9E9 is still in the cloud");
});

await t('after the pull, both devices\' ticks are kept and uploaded once', async () => {
  FS.holdGetDocs = null; release(); await settle(); await flushNow();
  assert.deepEqual(local(), keys(1, 2, 3, 4, 5, 6, 7, 8, 9, 10));
  assert.deepEqual(cloud(), keys(1, 2, 3, 4, 5, 6, 7, 8, 9, 10));
  assert.equal(showWrites(), 1);
});

await t('a FAILED pull: still nothing uploaded, and the pull is retried later', async () => {
  globalThis.__auth.emit(null); await settle();
  FS.docs.set(PATH, show(eps(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11))); // computer ticks S9E11 while the phone is closed
  FS.failNextGetDocs = true;
  const before = FS.writes.length;
  globalThis.__auth.emit({ uid: 'u1', email: 'a@x.co' }); await settle();
  D.markEpisode('tmdb:1', 9, 12, 45);
  await flushNow();
  assert.equal(FS.writes.filter(([op, p]) => (op === 'set' || op === 'update') && p === PATH).length, 1, 'no new show upload after the failed pull');
  assert.ok(FS.writes.length === before, 'nothing written at all');
  const realNow = Date.now;
  Date.now = () => realNow() + 31000; // 30 s later: the next flush retries the pull
  try { await flushNow(); await flushNow(); } finally { Date.now = realNow; }
  assert.deepEqual(cloud(), keys(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12), 'both the S9E11 from the computer and S9E12 from here');
  assert.deepEqual(local(), cloud());
});

globalThis.__auth.emit(null); await settle();
console.log(`\n${n} cloud pull first tests passed`);
process.exit(0);
