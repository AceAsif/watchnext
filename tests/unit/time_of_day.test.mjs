// Stats → Habits "By time of day": local clock bands, bulk batches left out.
//   node tests/unit/time_of_day.test.mjs
import assert from 'node:assert/strict';
process.env.TZ = 'Australia/Hobart';
const S = await import('../../src/components/statsLogic.js');

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const ev = (ts) => ({ year: '2026', day: ts.slice(0, 10), wd: 0, minute: ts.slice(0, 16), ts });

t('timeBand uses the local clock (Hobart, UTC+11 in summer)', () => {
  assert.equal(S.timeBand('2026-12-01T10:30:00.000Z'), 3);  // 9:30 pm Hobart -> Night
  assert.equal(S.timeBand('2026-12-01T15:00:00.000Z'), 4);  // 2 am -> Late night
  assert.equal(S.timeBand('2026-12-01T00:00:00.000Z'), 0);  // 11 am -> Morning
  assert.equal(S.timeBand('2026-12-01T03:00:00.000Z'), 1);  // 2 pm -> Afternoon
  assert.equal(S.timeBand('2026-12-01T07:00:00.000Z'), 2);  // 6 pm -> Evening
});
t('timeBand: a date without a time, or junk, is -1', () => {
  assert.equal(S.timeBand('2026-12-01'), -1); assert.equal(S.timeBand(''), -1); assert.equal(S.timeBand(undefined), -1);
});
t('computeHabits: timeRows count timed watches; a bulk batch is left out', () => {
  const batch = Array.from({ length: 15 }, (_, i) => ev(`2026-12-02T03:00:${String(i).padStart(2, '0')}.000Z`));
  const h = S.computeHabits([ev('2026-12-01T10:30:00.000Z'), ev('2026-12-01T11:30:00.000Z'), ...batch], 'all');
  assert.deepEqual(h.timeRows.map((r) => r.value), [0, 0, 0, 2, 0]);
  assert.equal(h.timeRows[3].label, 'Night (9pm–12am)');
});

console.log(`\n${n} time of day tests passed`);
