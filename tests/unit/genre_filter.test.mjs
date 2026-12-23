// Genre filter (Shows and Movies) and Year filter (Movies), from genres already saved on titles.
//   node tests/unit/genre_filter.test.mjs
import assert from 'node:assert/strict';
import * as L from '../../src/components/libraryLogic.js';
import { groupMovies } from '../../src/components/movieGroupsLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const h = { watchedCount: (s) => Object.keys(s.watched || {}).length, lastWatchDate: () => '' };
const show = (name, genres, extra = {}) => [name, { name, followed: true, watched: {}, genres, ...extra }];
const shows = [show('Dark', ['Drama', 'Mystery']), show('Bluey', ['Animation', 'Kids']), show('Severance', ['Drama', 'Mystery']), show('Old', undefined), show('Gone', ['Drama'], { followed: false })];

t('a genre keeps only followed shows that have it; All keeps everything as before', () => {
  assert.deepEqual(L.filterShows(shows, { ...L.DEFAULT_SHOW_FILTERS, genre: 'Drama' }, h).map((x) => x[0]), ['Dark', 'Severance']);
  assert.equal(L.filterShows(shows, L.DEFAULT_SHOW_FILTERS, h).length, 4);
  assert.equal(L.filterShows(shows, { status: 'All', platform: 'All', query: '' }, h).length, 4, 'old filter objects (no genre) still work');
});
t('a show with no genres saved never matches a genre', () => assert.ok(!L.filterShows(shows, { genre: 'Mystery' }, h).some((x) => x[0] === 'Old')));
t('genre combines with name and the other filters', () => {
  assert.deepEqual(L.filterShows(shows, { genre: 'Drama', query: 'sev' }, h).map((x) => x[0]), ['Severance']);
});
t('Genre options: All first with the total, then genres by count, ties A→Z; each title counted once', () => {
  const o = L.genreOptions([['a', { genres: ['Drama', 'Drama', 'Mystery'] }], ['b', { genres: ['Animation'] }], ['c', { genres: ['Drama'] }], ['d', {}]], (x) => x[1].genres);
  assert.deepEqual(o, [{ id: 'All', label: 'All genres', count: 4 }, { id: 'Drama', label: 'Drama', count: 2 }, { id: 'Animation', label: 'Animation', count: 1 }, { id: 'Mystery', label: 'Mystery', count: 1 }]);
});
t('isFiltered / emptyKind / describeFilters know about the genre', () => {
  assert.equal(L.isFiltered({ genre: 'Drama' }), true); assert.equal(L.isFiltered(L.DEFAULT_SHOW_FILTERS), false);
  assert.equal(L.emptyKind(10, { query: 'x', genre: 'Drama' }), 'filters'); assert.equal(L.emptyKind(10, { query: 'x', genre: 'All' }), 'name');
  assert.deepEqual(L.describeFilters({ status: 'All', platform: 'All', genre: 'Drama', query: '' }), ['Genre: Drama']);
});

const watched = [
  { index: 0, tmdbId: 1, name: 'Up', year: '2009', watchedAt: '2026-03-01', genres: ['Animation', 'Comedy'] },
  { index: 1, tmdbId: 1, name: 'Up', year: '2009', watchedAt: '2025-01-01' }, // older viewing, imported without genres
  { index: 2, tmdbId: 2, name: 'Heat', year: '1995', watchedAt: '2026-02-01', genres: ['Crime'] },
  { index: 3, tmdbId: 3, name: 'Old import', year: '1995', watchedAt: '2026-01-01' },
];
const groups = groupMovies(watched);
t('a film\'s genres come from any of its viewings', () => { assert.deepEqual(L.groupGenres(groups.find((g) => g.tmdbId === 1)), ['Animation', 'Comedy']); assert.equal(L.groupGenres(groups.find((g) => g.tmdbId === 3)), null); });
t('Movies: genre and year filters, alone and together, with the name and sort', () => {
  const names = (...a) => L.shownMovies(groups, ...a).map((g) => g.name);
  assert.deepEqual(names('', 'recent', 'Comedy'), ['Up']);
  assert.deepEqual(names('', 'title', 'All', '1995'), ['Heat', 'Old import']);
  assert.deepEqual(names('', 'recent', 'Crime', '1995'), ['Heat']);
  assert.deepEqual(names('he', 'recent', 'Comedy'), []);
  assert.deepEqual(names('', 'recent'), ['Up', 'Heat', 'Old import'], 'defaults show everything, newest first');
});
t('Year options: All, then each release year newest first with counts; junk years left out', () => {
  assert.deepEqual(L.yearOptions([...groups, { year: 'n/a' }, { year: null }]), [{ id: 'All', label: 'All years', count: 5 }, { id: '2009', label: '2009', count: 1 }, { id: '1995', label: '1995', count: 2 }]);
});
console.log(`\n${n} genre filter tests passed`);
