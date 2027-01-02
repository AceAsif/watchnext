// "Anniversary" on Up Next: years since you started a favourite.
//   node tests/unit/anniversary.test.mjs
import assert from 'node:assert/strict';
process.env.TZ = 'Australia/Hobart';
const { anniversaries, anniversaryLine } = await import('../../src/components/anniversaryLogic.js');

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const shows = {
  a: { name: 'Dark', favourite: true, watched: { '1x1': { at: '2024-01-01T23:00:00.000Z' }, '1x2': { at: '2025-03-01T10:00:00.000Z' } } }, // 2 Jan 2024 Hobart
  b: { name: 'Not fav', watched: { '1x1': { at: '2025-01-01T23:00:00.000Z' } } },
  c: { name: 'Fav other day', favourite: true, watched: { '1x1': { at: '2025-05-05T10:00:00.000Z' } } },
  d: { name: 'Started today', favourite: true, watched: { '1x1': { at: '2027-01-01T23:00:00.000Z' } } },
  e: { name: 'Bluey', favourite: true, watched: { '1x1': { at: '2026-01-01T23:00:00.000Z' } } },
};

t('favourites started on this day in earlier years, most years first', () => {
  assert.deepEqual(anniversaries(shows, '2027-01-02').map((a) => [a.id, a.years]), [['a', 3], ['e', 1]]);
});
t('the line reads well; bad dates are safe', () => {
  assert.equal(anniversaryLine({ name: 'Bluey', years: 1 }), '1 year since you started Bluey ♥');
  assert.equal(anniversaryLine({ name: 'Dark', years: 3 }), '3 years since you started Dark ♥');
  assert.deepEqual(anniversaries(shows, 'x'), []);
  assert.deepEqual(anniversaries(null, '2027-01-02'), []);
});

console.log(`\n${n} anniversary tests passed`);
