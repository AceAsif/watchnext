// Ratings grid on the show page: a heat cell per episode.
//   node tests/unit/ratings_grid.test.mjs
import assert from 'node:assert/strict';
import { ratedEpisodes, seasonLines, ratingGrid, heatLevel } from '../../src/components/epRatingsLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const show = { seasons: [{ n: 1, count: 4 }, { n: 2, count: 3 }], epRatings: { '1x1': { r: 4.5, at: 'x' }, '1x3': { r: 2, at: 'x' }, '2x5': { r: 1, at: 'x' } } };

t('a row per rated season, a cell per episode', () => {
  const g = ratingGrid(seasonLines(ratedEpisodes(show), show.seasons));
  assert.deepEqual(g.map((r) => [r.n, r.cells.map((c) => c.r)]), [[1, [4.5, null, 2, null]], [2, [null, null, null, null, 1]]]);
});
t('heat levels 0..5', () => {
  assert.deepEqual([null, 0.5, 1, 1.5, 3, 4.5, 5].map(heatLevel), [0, 1, 1, 2, 3, 5, 5]);
  assert.deepEqual(ratingGrid([]), []);
});

console.log(`\n${n} ratings grid tests passed`);
