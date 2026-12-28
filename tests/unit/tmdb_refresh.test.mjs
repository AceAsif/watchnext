// Opening a show page refreshes the saved TMDB fields (status, episode count …) only when they changed.
//   node tests/unit/tmdb_refresh.test.mjs
import assert from 'node:assert/strict';
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const D = await import('../../src/store/db.js');
const { isFinishedShow } = await import('../../src/components/finishCardLogic.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };

const eps = (count) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`6x${i + 1}`, { at: '2026-12-20T10:00:00.000Z', min: 30, n: 1 }]));
// What TMDB's /tv/{id} returns (the show page's About / cast request).
const tv = (o = {}) => ({ id: 77, name: 'Emily in Paris', poster_path: '/e.jpg', backdrop_path: null, status: 'Returning Series', number_of_episodes: 10, genres: [{ name: 'Comedy' }], seasons: [{ season_number: 6, episode_count: 10, air_date: '2026-12-01' }], episode_run_time: [30], last_episode_to_air: { air_date: '2026-12-18', season_number: 6, episode_number: 10 }, next_episode_to_air: null, ...o });
D.update((s) => { s.shows['tmdb:77'] = { name: 'Emily in Paris', followed: true, watched: eps(10), ...D.tmdbFields(tv()) }; });
D.takeDirty();

t('same details from TMDB: nothing saved, nothing queued for upload', () => {
  const before = D.getState().shows['tmdb:77'];
  assert.equal(D.refreshTmdbFields('tmdb:77', tv()), false);
  assert.equal(D.getState().shows['tmdb:77'], before, 'same record');
  assert.equal(D.takeDirty().showIds.size, 0);
});
t('TMDB now says Ended: saved, queued for upload, and the "You finished" card appears by itself', () => {
  assert.equal(isFinishedShow(D.getState().shows['tmdb:77']), false);
  assert.equal(D.refreshTmdbFields('tmdb:77', tv({ status: 'Ended' })), true);
  const s = D.getState().shows['tmdb:77'];
  assert.equal(s.status, 'Ended'); assert.equal(s.watched['6x1'].min, 30, 'watch history untouched');
  assert.ok(D.takeDirty().showIds.has('tmdb:77'));
  assert.equal(isFinishedShow(s), true);
  assert.equal(D.refreshTmdbFields('tmdb:77', tv({ status: 'Ended' })), false, 'and only once');
});
t('a new season on TMDB updates the episode count, so a "Mark as finished" no longer counts', () => {
  D.setShowFinished('tmdb:77', true);
  assert.equal(D.refreshTmdbFields('tmdb:77', tv({ status: 'Returning Series', number_of_episodes: 18 })), true);
  const s = D.getState().shows['tmdb:77'];
  assert.equal(s.totalEpisodes, 18); assert.ok(s.markedFinished); assert.equal(isFinishedShow(s), false);
});
t('details for another show (a late answer after Fix TMDB match) or nothing: ignored', () => {
  assert.equal(D.refreshTmdbFields('tmdb:77', tv({ id: 78, status: 'Ended' })), false);
  assert.equal(D.refreshTmdbFields('tmdb:77', null), false);
  assert.equal(D.refreshTmdbFields('tmdb:404', tv()), false);
});
t('a partial answer (no status or no episode count) never blanks the saved details', () => {
  const before = D.getState().shows['tmdb:77'];
  assert.equal(D.refreshTmdbFields('tmdb:77', { id: 77, name: 'Emily in Paris' }), false);
  assert.equal(D.refreshTmdbFields('tmdb:77', tv({ number_of_episodes: null, seasons: [] })), false);
  assert.equal(D.refreshTmdbFields('tmdb:77', tv({ status: null })), false);
  assert.equal(D.getState().shows['tmdb:77'], before);
});

console.log(`\n${n} tmdb refresh tests passed`);
