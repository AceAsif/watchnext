// TMDB "429 Too Many Requests": wait and retry, at most 3 times, then a clear error.
//   node tests/unit/tmdb_backoff.test.mjs
import assert from 'node:assert/strict';
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const D = await import('../../src/store/db.js');
const T = await import('../../src/api/tmdb.js');
D.update((s) => { s.settings.tmdbKey = 'TESTKEY'; });

let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok  -', name); };
const resp = (status, body = {}) => ({ status, ok: status < 300, json: async () => body, headers: { get: (h) => (h === 'Retry-After' ? '0' : null) } });

await t('backoffMs: Retry-After wins, else 1.5 s doubling, capped at 10 s', () => {
  assert.equal(T.backoffMs(0, '2'), 2000); assert.equal(T.backoffMs(0, '0'), 0);
  assert.deepEqual([0, 1, 2].map((i) => T.backoffMs(i, null)), [1500, 3000, 6000]);
  assert.equal(T.backoffMs(5, null), 10000); assert.equal(T.backoffMs(0, '600'), 10000);
  assert.equal(T.backoffMs(1, 'soon'), 3000);
});
await t('two 429s then OK: the answer comes back', async () => {
  let calls = 0;
  globalThis.fetch = async () => (++calls <= 2 ? resp(429) : resp(200, { id: 1 }));
  assert.deepEqual(await T.movieDetails(1), { id: 1 });
  assert.equal(calls, 3);
});
await t('always 429: gives up after 3 retries with a clear error', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return resp(429); };
  await assert.rejects(T.movieDetails(1), /TMDB is busy right now/);
  assert.equal(calls, 4);
});

console.log(`\n${n} tmdb backoff tests passed`);
