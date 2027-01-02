// Cost per hour: monthly price / hours watched there in the last 30 days.
//   node tests/unit/cost_per_hour.test.mjs
import assert from 'node:assert/strict';
process.env.TZ = 'Australia/Hobart';
const { recentPlatformMinutes, readPrices, setPrice, costRows, costLine, PRICES_KEY } = await import('../../src/components/costPerHourLogic.js');

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

t('minutes per platform in the last 30 days only', () => {
  const shows = {
    a: { platform: 'netflix', watched: { '1x1': { at: '2026-12-20T10:00:00.000Z', min: 50 }, '1x2': { at: '2026-11-01T10:00:00.000Z', min: 50 } } },
    b: { watched: { '1x1': { at: '2026-12-20T10:00:00.000Z' } } }, // no platform
  };
  const movies = [{ platform: 'stan', status: 'watched', watchedAt: '2026-12-31T10:00:00.000Z', runtimeMin: 100 }, { platform: 'stan', status: 'planned', watchedAt: '2026-12-31T10:00:00.000Z' }];
  assert.deepEqual(recentPlatformMinutes(shows, movies, '2027-01-02'), { netflix: 50, stan: 100 });
  assert.deepEqual(recentPlatformMinutes(shows, movies, 'bad'), {});
});
t('prices saved, cleared by an empty box, bad data ignored', () => {
  const s = mem();
  let p = setPrice(s, {}, 'netflix', '18,99');
  assert.deepEqual(readPrices(s), { netflix: 18.99 });
  p = setPrice(s, p, 'netflix', '');
  assert.deepEqual(p, {});
  s.m.set(PRICES_KEY, '{"x":"1","y":-2,"z":5}');
  assert.deepEqual(readPrices(s), { z: 5 });
});
t('rows and words: per hour, not watched, no price', () => {
  const rows = costRows({ netflix: 600, stan: 90 }, { netflix: 20, disney: 14 });
  assert.deepEqual(rows.map((r) => [r.id, r.hours, r.perHour]), [['netflix', 10, 2], ['stan', 1.5, null], ['disney', 0, null]]);
  assert.equal(costLine(rows[0]), '$20.00 a month · 10 h · $2.00 an hour');
  assert.equal(costLine(rows[1]), '1.5 h in 30 days · add the monthly price');
  assert.equal(costLine(rows[2]), '$14.00 a month · not watched in 30 days');
});

console.log(`\n${n} cost per hour tests passed`);
