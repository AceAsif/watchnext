// Show page: your average rating per season.
//   node tests/unit/season_score.test.mjs
import assert from 'node:assert/strict';
const { seasonScore } = await import('../../src/store/epRatings.js');

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };

t('average of the rated episodes of one season, one decimal', () => {
  const map = { '1x1': { r: 4 }, '1x2': { r: 4.5 }, '1x3': { r: 5 }, '2x1': { r: 1 } };
  assert.deepEqual(seasonScore(map, 1), { avg: 4.5, n: 3 });
  assert.deepEqual(seasonScore(map, 2), { avg: 1, n: 1 });
});
t('season 10 is not season 1, and bad entries are skipped', () => {
  const map = { '10x1': { r: 2 }, '1x1': { r: 4 }, '1x2': { r: 0 }, '1x3': 'junk', 'bad': { r: 5 } };
  assert.deepEqual(seasonScore(map, 1), { avg: 4, n: 1 });
  assert.deepEqual(seasonScore(map, 10), { avg: 2, n: 1 });
});
t('nothing rated: null', () => {
  assert.equal(seasonScore({}, 1), null); assert.equal(seasonScore(undefined, 1), null);
  assert.equal(seasonScore({ '2x1': { r: 3 } }, 1), null);
});

console.log(`\n${n} season score tests passed`);
