// Flight mode: save Up Next posters for offline.
//   node tests/unit/flight_mode.test.mjs
import assert from 'node:assert/strict';
import { flightPosterUrls, savePosters } from '../../src/components/flightModeLogic.js';

let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok  -', name); };
const img = (p, s) => (p ? `https://image.tmdb.org/t/p/${s}${p}` : null);

await t('two sizes per poster, no repeats, shows without a poster skipped', () => {
  const a = { show: { poster: '/a.jpg' } };
  const urls = flightPosterUrls([a, { show: { poster: null } }], [a, { show: { poster: '/b.jpg' } }], img);
  assert.deepEqual(urls, ['https://image.tmdb.org/t/p/w92/a.jpg', 'https://image.tmdb.org/t/p/w185/a.jpg', 'https://image.tmdb.org/t/p/w92/b.jpg', 'https://image.tmdb.org/t/p/w185/b.jpg']);
  assert.deepEqual(flightPosterUrls(null, null, img), []);
});
await t('counts what came back; failures and offline are skipped', async () => {
  const seen = [];
  const f = async (u, o) => { seen.push([u, o.mode]); if (u === 'bad') throw new Error('offline'); return u === 'no' ? { ok: false, type: 'basic' } : { ok: false, type: 'opaque' }; };
  assert.equal(await savePosters(['a', 'bad', 'no', 'b', 'c'], f, 2), 3);
  assert.equal(seen.length, 5);
  assert.ok(seen.every(([, m]) => m === 'no-cors'));
  assert.equal(await savePosters([], f), 0);
});

console.log(`\n${n} flight mode tests passed`);
