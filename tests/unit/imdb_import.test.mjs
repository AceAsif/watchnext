// IMDb ratings import: rows become Letterboxd-style rows.
//   node tests/unit/imdb_import.test.mjs
import assert from 'node:assert/strict';
import { isImdbCsv, imdbToLetterboxd } from '../../src/components/imdbImportLogic.js';
import { csvRecords, buildPlan } from '../../src/components/letterboxdLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const CSV = 'Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors\n' +
  'tt1,9,2020-03-22,Inception,Inception,u,Movie,8.8,148,2010,"Action, Sci-Fi",1,2010-07-16,Nolan\n' +
  'tt2,10,2021-01-01,Breaking Bad,,u,TV Series,9.5,49,2008,Drama,1,,\n' +
  'tt3,7,2019-05-05,Ep,,u,TV Episode,8,40,2012,Drama,1,,\n' +
  'tt4,3,,Old Film,,u,TV Movie,6,90,1999,Drama,1,,\n';

t('spots an IMDb export, not a Letterboxd one', () => {
  assert.equal(isImdbCsv(CSV), true);
  assert.equal(isImdbCsv('Date,Name,Year,Letterboxd URI,Rating\n'), false);
});
t('films only, 1-10 to half stars, date rated kept', () => {
  const c = imdbToLetterboxd(csvRecords(CSV));
  assert.equal(c.skipped, 2);
  assert.deepEqual(c.watched, [{ Name: 'Inception', Year: '2010', Date: '2020-03-22' }, { Name: 'Old Film', Year: '1999', Date: '' }]);
  assert.deepEqual(c.ratings, [{ Name: 'Inception', Year: '2010', Rating: '4.5' }, { Name: 'Old Film', Year: '1999', Rating: '1.5' }]);
});
t('newer exports write types like tvMovie and tvSeries', () => {
  const c = imdbToLetterboxd([{ Title: 'A', 'Title Type': 'tvMovie', 'Your Rating': '8' }, { Title: 'B', 'Title Type': 'tvSeries', 'Your Rating': '8' }, { Title: 'C', 'Title Type': 'movie' }]);
  assert.deepEqual(c.watched.map((w) => w.Name), ['A', 'C']); assert.equal(c.skipped, 1);
});
t('the Letterboxd plan takes them as watched, rated films', () => {
  const c = imdbToLetterboxd(csvRecords(CSV));
  const plan = buildPlan({ watched: c.watched, ratings: c.ratings });
  assert.equal(plan.counts.films, 2); assert.equal(plan.counts.rated, 2);
  assert.deepEqual(plan.films.find((f) => f.name === 'Inception').views.map((v) => [v.day, v.rating]), [['2020-03-22', 4.5]]);
});

console.log(`\n${n} imdb import tests passed`);
