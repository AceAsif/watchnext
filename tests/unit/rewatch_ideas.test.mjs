// "Worth a rewatch" on Up Next.
//   node tests/unit/rewatch_ideas.test.mjs
import assert from 'node:assert/strict';
process.env.TZ = 'Australia/Hobart';
const { rewatchIdeas } = await import('../../src/components/rewatchIdeasLogic.js');

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const lw = (s) => s.last;
const shows = {
  a: { name: 'Loved old', rating: 5, last: '2021-06-01T10:00:00.000Z' },
  b: { name: 'Heart old', favourite: true, rating: 3, last: '2022-12-01T10:00:00.000Z' },
  c: { name: 'Loved recent', rating: 4.5, last: '2025-06-01T10:00:00.000Z' },
  d: { name: 'Meh old', rating: 3.5, last: '2015-01-01T10:00:00.000Z' },
  e: { name: 'Dropped', rating: 5, dropped: true, last: '2015-01-01T10:00:00.000Z' },
  f: { name: 'Rewatching', rating: 5, rewatch: { round: 2, started: '2026-12-01' }, last: '2015-01-01T10:00:00.000Z' },
  g: { name: 'No date', rating: 5 },
};

t('loved and 3+ years old, longest ago first', () => {
  assert.deepEqual(rewatchIdeas(shows, '2027-01-01', lw).map((x) => [x.id, x.years]), [['a', 5], ['b', 4]]);
});
t('max rows and bad date', () => {
  assert.equal(rewatchIdeas(shows, '2027-01-01', lw, 3, 1).length, 1);
  assert.deepEqual(rewatchIdeas(shows, '', lw), []);
});

console.log(`\n${n} rewatch ideas tests passed`);
