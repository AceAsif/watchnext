// Friend compare v2: "Watch together" = on both your watchlists.
//   node tests/unit/watch_together.test.mjs
import assert from 'node:assert/strict';
import { buildCompareFile, parseCompareFile, compareLibraries, myExtras } from '../../src/components/compareLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const me = {
  shows: { a: { name: 'Severance', tmdbId: 95396, watchlist: true, poster: '/s.jpg' }, b: { name: 'Dark', tmdbId: 70523, followed: true, watched: { '1x1': {} } }, c: { name: 'Only mine', watchlist: true } },
  movies: [{ name: 'Dune', tmdbId: 438631, status: 'planned', year: 2021 }, { name: 'Up', tmdbId: 14160, status: 'watched', watchedAt: '2020-01-01' }],
};
const friend = {
  shows: { x: { name: 'Severance', tmdbId: 95396, watchlist: true }, y: { name: 'Dark', tmdbId: 70523, watchlist: true } },
  movies: [{ name: 'Dune', tmdbId: 438631, status: 'planned', year: 2021 }, { name: 'Up', tmdbId: 14160, status: 'planned' }],
};

t('the file carries your watchlist (shows and planned films) and reads back', () => {
  const f = buildCompareFile(me, 'Asif');
  assert.deepEqual(f.wl.map((w) => [w.k, w.n]), [['tv', 'Severance'], ['tv', 'Only mine'], ['mv', 'Dune']]);
  assert.deepEqual(parseCompareFile(JSON.stringify(f)).wl, f.wl);
});
t('Watch together: only titles on both watchlists, by name', () => {
  const mine = buildCompareFile(me, 'Me');
  const theirs = parseCompareFile(JSON.stringify(buildCompareFile(friend, 'Sam')));
  const r = compareLibraries(mine, theirs, myExtras(me));
  assert.deepEqual(r.together.map((x) => [x.kind, x.n]), [['movie', 'Dune'], ['show', 'Severance']]);
});
t('an older file without a watchlist, or bad rows, gives nothing', () => {
  const old = parseCompareFile({ kind: 'watchnext-compare', v: 1, name: 'Old', shows: [], movies: [] });
  assert.deepEqual(old.wl, []);
  assert.deepEqual(compareLibraries(buildCompareFile(me, 'Me'), old, myExtras(me)).together, []);
  const bad = parseCompareFile({ kind: 'watchnext-compare', v: 1, wl: [null, { k: 'x', n: 'A' }, { k: 'tv', n: '' }, { k: 'mv', n: 'Ok', p: 'http://evil' }] });
  assert.deepEqual(bad.wl, [{ k: 'mv', id: null, n: 'Ok' }]);
});

console.log(`\n${n} watch together tests passed`);
