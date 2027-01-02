// Poster cache cap in public/sw.js: the oldest saved images go first.
//   node tests/unit/poster_cache.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok  -', name); };
// Run sw.js in a sandbox with a fake service-worker scope, then read its trimImages.
const ctx = { self: { addEventListener: () => {}, location: { origin: 'http://x' } }, caches: {}, URL, fetch: () => {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8') + '\nthis.trimImages = trimImages; this.IMG_MAX = IMG_MAX;', ctx);
const fakeCache = (count) => { let keys = Array.from({ length: count }, (_, i) => `k${i}`); return { keys: async () => [...keys], delete: async (k) => { keys = keys.filter((x) => x !== k); return true; }, get list() { return keys; } }; };

await t('over the cap: the oldest are removed, the newest kept', async () => {
  const c = fakeCache(8);
  await ctx.trimImages(c, 5);
  assert.deepEqual(c.list, ['k3', 'k4', 'k5', 'k6', 'k7']);
});
await t('under the cap: nothing removed; the cap is 1500', async () => {
  const c = fakeCache(3);
  await ctx.trimImages(c, 5);
  assert.equal(c.list.length, 3);
  assert.equal(ctx.IMG_MAX, 1500);
});

console.log(`\n${n} poster cache tests passed`);
