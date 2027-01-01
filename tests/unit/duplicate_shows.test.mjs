// "Duplicate shows" in Settings.
//   node tests/unit/duplicate_shows.test.mjs
import assert from 'node:assert/strict';
import { findDuplicateShows } from '../../src/components/duplicateShowsLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const seen = (s) => Object.keys(s.watched || {}).length;
const ids = (groups) => groups.map((g) => g.map((r) => r[0]));

t('same TMDB id, most watched copy first', () => {
  const shows = {
    'tmdb:5': { name: 'Dark', tmdbId: 5, watched: { '1x1': {} } },
    'tvdb:9': { name: 'Dark (2017)', tmdbId: 5, watched: { '1x1': {}, '1x2': {} } },
    'tmdb:6': { name: 'Other', tmdbId: 6 },
  };
  assert.deepEqual(ids(findDuplicateShows(shows, seen)), [['tvdb:9', 'tmdb:5']]);
});
t('same name, one not linked to TMDB', () => {
  const shows = { 'name:the office': { name: 'The  Office' }, 'tmdb:2316': { name: 'The Office', tmdbId: 2316 } };
  assert.deepEqual(ids(findDuplicateShows(shows, seen)), [['name:the office', 'tmdb:2316']]);
});
t('same name but different TMDB ids is not a copy (remakes)', () => {
  const shows = { 'tmdb:1': { name: 'The Office', tmdbId: 1 }, 'tmdb:2': { name: 'The Office', tmdbId: 2 } };
  assert.deepEqual(findDuplicateShows(shows, seen), []);
});
t('groups sorted by name; bad input is safe', () => {
  const shows = { a: { name: 'Zed' }, b: { name: 'zed' }, c: { name: 'Alf' }, d: { name: 'ALF' }, e: null };
  assert.deepEqual(ids(findDuplicateShows(shows, seen)), [['c', 'd'], ['a', 'b']]);
  assert.deepEqual(findDuplicateShows(null, seen), []);
});

console.log(`\n${n} duplicate shows tests passed`);
