// Settings → Export → "For Letterboxd": a CSV Letterboxd's import page reads.
//   node tests/unit/letterboxd_export.test.mjs
import assert from 'node:assert/strict';
process.env.TZ = 'Australia/Hobart';
const C = await import('../../src/components/csvExport.js');

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const state = { movies: [
  { tmdbId: 438631, name: 'Dune', year: 2021, status: 'watched', watchedAt: '2021-10-21T10:00:00.000Z', rating: 4.5, note: 'Big, "loud"' },
  { tmdbId: 438631, name: 'Dune', year: 2021, status: 'watched', watchedAt: '2024-03-01T09:00:00.000Z', rating: 5 },
  { tmdbId: 2, name: 'Planned', status: 'planned' },
  { name: '=Evil', year: 1999, status: 'watched', watchedAt: '2020-01-01', rating: 3.3 },
] };

t('one row per watched viewing, oldest first, a later viewing is a Rewatch', () => {
  const rows = C.letterboxdRows(state);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => [r[1], r[5]]), [['=Evil', 'No'], ['Dune', 'No'], ['Dune', 'Yes']]);
  assert.equal(rows[1][3], '2021-10-21');          // local date (21 Oct, 9 pm Hobart)
});
t('ratings off the half-star scale are left empty', () => {
  const rows = C.letterboxdRows(state);
  assert.deepEqual(rows.map((r) => r[4]), ['', 4.5, 5]);
});
t('the file: Letterboxd headers, no BOM, formula-safe text, quotes escaped', () => {
  const { text, count, fileName } = C.buildCsv('letterboxd', state, '2027-01-01');
  assert.equal(count, 3); assert.equal(fileName, 'watchnext-letterboxd-2027-01-01.csv');
  assert.ok(text.startsWith('tmdbID,Title,Year,WatchedDate,Rating,Rewatch,Review\r\n'));
  assert.ok(text.includes(",'=Evil,") && text.includes('"Big, ""loud"""'));
  assert.equal(C.csvDoneText('letterboxd', 3), 'Saved 3 films for Letterboxd as a CSV file.');
});

console.log(`\n${n} letterboxd export tests passed`);
