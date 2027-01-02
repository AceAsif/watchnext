// Discover "Never suggest" genres.
//   node tests/unit/no_genres.test.mjs
import assert from 'node:assert/strict';
import { readNoGenres, toggleNoGenre, blockedByGenre, NO_GENRES_KEY } from '../../src/components/noGenresLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

t('toggle on and off, saved', () => {
  const s = mem();
  let l = toggleNoGenre(s, readNoGenres(s), 'horror');
  assert.deepEqual(readNoGenres(s), ['horror']);
  l = toggleNoGenre(s, l, 'horror');
  assert.deepEqual(l, []);
  assert.deepEqual(readNoGenres(s), []);
});
t('bad saved data is ignored', () => {
  const s = mem();
  s.m.set(NO_GENRES_KEY, '["horror","nonsense",5]');
  assert.deepEqual(readNoGenres(s), ['horror']);
  s.m.set(NO_GENRES_KEY, '{bad');
  assert.deepEqual(readNoGenres(s), []);
});
t('a card with any blocked genre is left out', () => {
  assert.equal(blockedByGenre({ g: ['drama', 'horror'] }, ['horror']), true);
  assert.equal(blockedByGenre({ g: ['drama'] }, ['horror']), false);
  assert.equal(blockedByGenre({}, ['horror']), false);
  assert.equal(blockedByGenre({ g: ['horror'] }, []), false);
});

console.log(`\n${n} no genres tests passed`);
