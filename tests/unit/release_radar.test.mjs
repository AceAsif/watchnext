// Release radar: digital release dates for watchlist films.
//   node tests/unit/release_radar.test.mjs
import assert from 'node:assert/strict';
import { digitalDate, needsCheck, radarRows, loadRadar, saveRadar } from '../../src/components/releaseRadarLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const J = { results: [
  { iso_3166_1: 'US', release_dates: [{ type: 3, release_date: '2027-01-01T00:00:00.000Z' }, { type: 4, release_date: '2027-02-10T00:00:00.000Z' }] },
  { iso_3166_1: 'AU', release_dates: [{ type: 4, release_date: '2027-03-01T00:00:00.000Z' }, { type: 4, release_date: '2027-02-20T00:00:00.000Z' }] },
] };

t('digital (type 4) date for the region, earliest; else the US one', () => {
  assert.deepEqual(digitalDate(J, 'AU'), { day: '2027-02-20', region: 'AU' });
  assert.deepEqual(digitalDate(J, 'GB'), { day: '2027-02-10', region: 'US' });
  assert.equal(digitalDate({ results: [{ iso_3166_1: 'AU', release_dates: [{ type: 3, release_date: '2027-01-01' }] }] }, 'AU'), null);
  assert.equal(digitalDate(null), null);
});
const NOW = Date.parse('2027-01-02T00:00:00Z');
const movies = [
  { tmdbId: 1, name: 'Soon', status: 'planned' }, { tmdbId: 2, name: 'Out', status: 'planned' }, { tmdbId: 3, name: 'Old', status: 'planned' },
  { tmdbId: 4, name: 'Watched', status: 'watched' }, { name: 'No id', status: 'planned' },
];
t('look up only films never checked, another region, or older than a week', () => {
  const cache = { 1: { at: '2027-01-01T00:00:00Z', region: 'AU' }, 2: { at: '2026-12-01T00:00:00Z', region: 'AU' }, 3: { at: '2027-01-01T00:00:00Z', region: 'US' } };
  assert.deepEqual(needsCheck(movies, cache, 'AU', NOW).map((m) => m.tmdbId), [2, 3]);
});
t('rows: from two weeks ago on, soonest first, "out" flagged', () => {
  const cache = { 1: { digital: { day: '2027-02-20', region: 'AU' } }, 2: { digital: { day: '2026-12-25', region: 'AU' } }, 3: { digital: { day: '2026-11-01', region: 'AU' } }, 4: { digital: { day: '2027-02-01', region: 'AU' } } };
  assert.deepEqual(radarRows(movies, cache, '2027-01-02').map((r) => [r.name, r.out]), [['Out', true], ['Soon', false]]);
});
t('cache save / load, bad data is safe', () => {
  const m = new Map(); const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  saveRadar(s, { 1: { at: 'x' } }); assert.deepEqual(loadRadar(s), { 1: { at: 'x' } });
  m.set('watchnext-release-radar-v1', '[1]'); assert.deepEqual(loadRadar(s), {});
});

console.log(`\n${n} release radar tests passed`);
