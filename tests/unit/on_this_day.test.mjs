// "On this day" on Up Next: earlier years' watches on today's local date.
//   node tests/unit/on_this_day.test.mjs
import assert from 'node:assert/strict';
process.env.TZ = 'Australia/Hobart';
const { onThisDay, yearsAgo } = await import('../../src/components/onThisDayLogic.js');

let n = 0;
const t = (name, f) => { f(); n++; };

const shows = {
  'tmdb:1': { name: 'Suits', watched: {
    '9x7': { at: '2025-01-01T10:00:00.000Z', n: 1 },   // 1 Jan 2025, 9 pm Hobart
    '9x8': { at: '2025-01-01T11:00:00.000Z', n: 1 },
    '1x1': { at: '2023-01-01T02:00:00.000Z', n: 1 },   // 1 Jan 2023, 1 pm Hobart
    '1x2': { at: '2026-12-31T20:00:00.000Z', n: 1 },   // UTC 31 Dec, but 1 Jan 2027 in Hobart: this year, left out
  } },
  'tmdb:2': { name: 'Import', watched: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`1x${i + 1}`, { at: '2024-12-31T20:00:30.000Z' }])) },
};
const movies = [
  { name: 'Dune', status: 'watched', watchedAt: '2024-01-01T09:00:00.000Z' },
  { name: 'Later', status: 'planned', watchedAt: '2024-01-01T09:00:00.000Z' },
];

t('rows by show and year, newest first', () => {
  const r = onThisDay(shows, movies, '2027-01-01');
  assert.deepEqual(r.map((x) => [x.name, x.years]), [['Suits', 2], ['Dune', 3], ['Suits', 4]]);
  assert.deepEqual(r[0].eps, ['S09·E07', 'S09·E08']);
});
t('a bulk import minute is left out', () => {
  assert.ok(!onThisDay(shows, movies, '2027-01-01').some((x) => x.name === 'Import'));
});
t('nothing on another day, and a bad date gives nothing', () => {
  assert.deepEqual(onThisDay(shows, movies, '2027-01-02'), []);
  assert.deepEqual(onThisDay(shows, movies, ''), []);
});
t('max rows', () => assert.equal(onThisDay(shows, movies, '2027-01-01', 1).length, 1));
t('years words', () => { assert.equal(yearsAgo(1), '1 year ago'); assert.equal(yearsAgo(3), '3 years ago'); });

console.log(`${n} on this day tests passed`);
