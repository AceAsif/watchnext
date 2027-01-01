import { mergeBackup } from './backupMerge.js';
import { mergeLetterboxd } from '../components/letterboxdLogic.js';
import { cleanRegion } from '../components/regionLogic.js';
import { blockedByWipe } from './wipeLogic.js';
import { setNoteIn, withNotes, withMovieNote } from './notes.js';
import { setRatingIn, withEpRatings } from './epRatings.js';
import { addOldView, removeOldView } from './oldViews.js';
import { cleanRating } from '../components/starsLogic.js';
import { setGoal, mergeGoals, sameGoals } from '../components/goalsLogic.js';
import { setHidden, mergeHidden, sameHidden } from '../components/hiddenLogic.js';
import * as Lists from '../components/listsLogic.js';
import * as People from '../components/peopleLogic.js';
import * as Rewatch from '../components/rewatchModeLogic.js';
import { localISODate } from '../components/showLogic.js';
import { localDate } from '../components/csvExport.js';
import { hotPatch, isDate } from '../components/hotLogic.js';
import { recordShown, relinkShown, mergeLog, sameLog } from '../components/hitLogic.js';
import { cleanTombs, lostKeys, addTombs, liftPresent } from './movieTombsLogic.js';
import * as Activity from '../components/activityLogic.js';
import { applyToShow as applyFirstDates } from '../components/firstDatesLogic.js';
import { notifyError } from '../components/appDialogs.js';
import { sameValue } from './liveShowMerge.js';

// Simple localStorage-backed store with a subscribe API.
// Single-user app, so no backend needed: everything lives in the browser.

const KEY = 'watchnext-state-v1';

const empty = () => ({
  shows: {},   // id -> show record (id is "tvdb:123" or "tmdb:456")
  movies: [],  // { name, watchedAt, runtimeMin }
  goals: {},   // yearly watch goals: { '2026': { episodes, movies, hours, at } } (see components/goalsLogic.js)
  hidden: {},  // Discover's "Not interested": { 'tv:1399': { on, at, name, … } } (see components/hiddenLogic.js)
  people: {},  // people you follow: { '<TMDB person id>': { id, name, on, at, dismissed } } (see components/peopleLogic.js)
  lists: {},   // your own lists ("Ramadan watch"): { '<id>': { id, name, at, items: [...] } } (see components/listsLogic.js)
  seenLog: {}, // Discover's hit rate: titles it put on screen { 'tv:1399': { at, name } } (see components/hitLogic.js)
  settings: { tmdbKey: '' },
});

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...empty(), ...JSON.parse(raw) };
  } catch (e) {
    console.error('Failed to load state', e);
  }
  return empty();
}

export const SAVE_FAILED_TEXT = 'WatchNext could not save on this device (its storage may be full). Your latest changes may be lost when you close the app. Sign in to sync them, or use Settings → Download backup.';
let saveWarned = false; // one warning, until a save works again
function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveWarned = false;
  } catch (e) {
    console.error('Failed to save state (storage full?)', e);
    if (!saveWarned) { saveWarned = true; notifyError(SAVE_FAILED_TEXT, { ms: 20000 }); }
  }
}

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function commit() {
  persist();
  listeners.forEach((fn) => fn(state));
}

export function update(mutator) {
  // shows/movies get fresh container references on every update, even though
  // individual mutators only reassign one key (`s.shows[id] = {...}`) rather
  // than replacing the whole object. Without this, `state.shows` is the same
  // object reference before and after a mutation, so anything memoized on
  // `[state.shows]` (Stats' big useMemo, for one) never recomputes unless the
  // component happens to fully remount — which mostly hides the bug, except
  // when a page is already open and a change arrives in the background (a
  // cloud-sync update from another device/tab is the main way this happens).
  // Individual show/movie objects inside stay reference-stable when unchanged,
  // which is the correct, standard immutable-update shape.
  const before = state.movies;
  state = { ...state, shows: { ...state.shows }, movies: [...state.movies] };
  mutator(state);
  trackMovieTombs(before, state.movies);
  commit();
}

// ---------------------------------------------------------------------------
// Dirty tracking for cloud sync (see store/cloud.js).
// Mutations below call markShowDirty()/markMoviesDirty() so the sync layer
// knows what changed since its last flush, without re-uploading everything.
// ---------------------------------------------------------------------------

let dirtyShows = new Set();
let dirtyMovies = false;
let dirtyGoals = false;
let dirtyHidden = false;
let dirtyLists = false;
let dirtyPeople = false;
let dirtySeen = false;
let deletedShows = new Set();

// Removed movie viewings ("tombs"), see store/movieTombsLogic.js. A viewing whose
// "name|watchedAt" key disappears from the list (removed, or moved to another date) is
// remembered here, and saved with the cloud movies, so a sign-in pull can't bring it back.
const MOVIE_TOMB_KEY = 'watchnext-movie-tombs-v1';
function loadMovieTombs() {
  try {
    const raw = localStorage.getItem(MOVIE_TOMB_KEY);
    if (raw) return cleanTombs(JSON.parse(raw));
  } catch (e) {
    console.error('Failed to load removed-movie list', e);
  }
  return [];
}
let movieTombs = loadMovieTombs();
function persistMovieTombs() {
  try {
    localStorage.setItem(MOVIE_TOMB_KEY, JSON.stringify(movieTombs));
  } catch (e) {
    console.error('Failed to save removed-movie list', e);
  }
}
export function getMovieTombs() {
  return movieTombs;
}
// Replace the list (the sign-in merge hands over the union of this device's and the cloud's).
export function setMovieTombs(list) {
  movieTombs = cleanTombs(list);
  persistMovieTombs();
}
// After every change: note the viewings that just disappeared, and lift the tomb of any
// viewing that is present again (logged again, imported, restored from a backup).
function trackMovieTombs(before, after) {
  if (before === after) return;
  let next = movieTombs;
  const gone = lostKeys(before, after);
  if (gone.length) next = addTombs(next, gone);
  if (next.length) next = liftPresent(next, after);
  if (next.length !== movieTombs.length || next.some((k, i) => k !== movieTombs[i])) {
    movieTombs = next;
    persistMovieTombs();
    markMoviesDirty(); // the list of removed viewings rides with the cloud movies
  }
}

// Persistent tombstones: ids the user has deleted for good. Kept in
// localStorage (unlike deletedShows, which is an in-memory flush queue that
// resets on reload) so a delete survives a reload/redeploy even when the async
// Firestore delete didn't land before the page unloaded. Without this,
// pullAndMerge (cloud.js) sees the still-present remote doc, finds it missing
// locally, and resurrects it. A tombstone is lifted only when the user
// deliberately re-adds a show with that id (see the add/import paths below).
const TOMB_KEY = 'watchnext-tombstones-v1';
function loadTombstones() {
  try {
    const raw = localStorage.getItem(TOMB_KEY);
    if (raw) return new Set(JSON.parse(raw));
  } catch (e) {
    console.error('Failed to load tombstones', e);
  }
  return new Set();
}
let tombstones = loadTombstones();
function persistTombstones() {
  try {
    localStorage.setItem(TOMB_KEY, JSON.stringify([...tombstones]));
  } catch (e) {
    console.error('Failed to save tombstones', e);
  }
}
// Wipe tombstones: "Delete everywhere" remembers the show ids it wiped, with the
// wipe's time, so a STALE device (one that never heard about the wipe) cannot push
// them back. Unlike a normal tombstone this one has to let a DELIBERATE restore
// from another device through: that device has seen the wipe, and stamps the show
// docs it uploads with that wipe's time (cloudEngine.js), which is how this device
// tells the two apart. Stored as { id: wipeTimeIso }.
const WIPE_TOMB_KEY = 'watchnext-wipe-tombstones-v1';
function loadWipeTombs() {
  try {
    const raw = localStorage.getItem(WIPE_TOMB_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object' && !Array.isArray(o)) return new Map(Object.entries(o).filter(([, at]) => typeof at === 'string'));
    }
  } catch (e) {
    console.error('Failed to load wipe tombstones', e);
  }
  return new Map();
}
let wipeTombs = loadWipeTombs();
function persistWipeTombs() {
  try {
    localStorage.setItem(WIPE_TOMB_KEY, JSON.stringify(Object.fromEntries(wipeTombs)));
  } catch (e) {
    console.error('Failed to save wipe tombstones', e);
  }
}
// Remember many wiped ids at once, tagged with the wipe's time (ISO).
export function addWipeTombstones(ids, wipeAt) {
  if (typeof wipeAt !== 'string' || isNaN(Date.parse(wipeAt))) return;
  let changed = false;
  for (const id of ids) { wipeTombs.set(id, wipeAt); changed = true; }
  if (changed) persistWipeTombs();
}

// Is this id blocked from being merged in from the cloud? `remoteWipeAt` is the
// wipe time stamped on the incoming cloud doc by the device that uploaded it (or
// undefined). A normal tombstone always blocks. A wipe tombstone blocks unless the
// uploader had already seen that wipe (or a later one).
export function isTombstoned(id, remoteWipeAt) {
  if (tombstones.has(id)) return true;
  const at = wipeTombs.get(id);
  return at === undefined ? false : blockedByWipe(at, remoteWipeAt);
}
export function clearTombstone(id) {
  if (tombstones.delete(id)) persistTombstones();
  if (wipeTombs.delete(id)) persistWipeTombs();
}
// A different Google account is taking over this device (see store/accountSwitch.js). The
// tombstones record what the PREVIOUS account deleted; left in place they would delete the
// same shows from the new account's cloud copy. Returns how many were cleared.
export function clearAllTombstones() {
  clearActivity(); // the log belongs to the previous account
  const n = tombstones.size + wipeTombs.size + movieTombs.length;
  if (movieTombs.length) { movieTombs = []; persistMovieTombs(); }
  if (tombstones.size) { tombstones = new Set(); persistTombstones(); }
  if (wipeTombs.size) { wipeTombs = new Map(); persistWipeTombs(); }
  return n;
}

export function markShowDirty(id) {
  dirtyShows.add(id);
}

export function markMoviesDirty() {
  dirtyMovies = true;
}

export function markGoalsDirty() {
  dirtyGoals = true;
}

export function markPeopleDirty() {
  dirtyPeople = true;
}

export function markListsDirty() {
  dirtyLists = true;
}

export function markHiddenDirty() {
  dirtyHidden = true;
}

export function markSeenDirty() {
  dirtySeen = true;
}

export function markShowDeleted(id) {
  queueShowDelete(id);
  tombstones.add(id); // remember it across reloads so it can't be resurrected
  persistTombstones();
}

// Queue the Firestore delete for a show WITHOUT adding a permanent tombstone: used
// to clean up a stale doc that a wipe tombstone just refused, and to retry a failed
// flush. (A permanent tombstone here would also block a later, deliberate restore.)
export function queueShowDelete(id) {
  deletedShows.add(id);
  dirtyShows.delete(id); // a deleted show must not also be pushed as an update
}

export function takeDirty() {
  const showIds = dirtyShows;
  const movies = dirtyMovies;
  const goals = dirtyGoals;
  const hidden = dirtyHidden;
  const lists = dirtyLists;
  const people = dirtyPeople;
  const seen = dirtySeen;
  const deletedIds = deletedShows;
  dirtyShows = new Set();
  dirtyMovies = false;
  dirtyGoals = false;
  dirtyHidden = false;
  dirtyLists = false;
  dirtyPeople = false;
  dirtySeen = false;
  deletedShows = new Set();
  return { showIds, movies, goals, hidden, lists, people, seen, deletedIds };
}

// ---------------------------------------------------------------------------
// Show helpers
// ---------------------------------------------------------------------------

export const epKey = (s, e) => `${s}x${e}`;

export function showId(show) {
  if (show.tvdbId) return `tvdb:${show.tvdbId}`;
  if (show.tmdbId) return `tmdb:${show.tmdbId}`;
  return `name:${show.name}`;
}

export function watchedCount(show) {
  return Object.keys(show.watched || {}).length;
}

export function lastWatched(show) {
  // Highest (season, episode) pair that has been watched.
  let best = null;
  for (const k of Object.keys(show.watched || {})) {
    const [s, e] = k.split('x').map(Number);
    if (!best || s > best[0] || (s === best[0] && e > best[1])) best = [s, e];
  }
  return best; // [season, episode] or null
}

// Includes episodes ticked in a rewatch round, so a show you're rewatching counts as recent.
export function lastWatchDate(show) {
  return Rewatch.latestWatch(show);
}

// --- "time left to finish" helpers (pure functions of a show record) ---
const PACE_BATCH_MIN = 15;    // a minute with >= this many watches is a bulk import
const PACE_WINDOW_DAYS = 120; // recent-pace lookback

// Episodes remaining. 0 when the show is complete or has no episode count yet.
export function episodesLeft(show) {
  const total = show.totalEpisodes || 0;
  if (!total) return 0;
  return Math.max(0, total - watchedCount(show));
}

// Rough hours remaining = episodes left x per-episode runtime (40m fallback).
export function hoursLeft(show) {
  const mins = episodesLeft(show) * (show.runtimeMin || 40);
  return mins > 0 ? Math.round(mins / 60) : 0;
}

// Finish-date estimate from THIS show's own recent watch pace. Returns
// { days, date } (date = "YYYY-MM-DD") or null when there isn't enough recent
// signal to be meaningful — so it never guesses off one binge or a stale show.
// Bulk-import minutes are de-skewed (counted once) so a backlog dump can't fake
// a blistering pace.
export function paceFinish(show) {
  const left = episodesLeft(show);
  if (left <= 0) return null;

  const entries = Object.values(show.watched || {}).filter((w) => w && w.at);
  if (entries.length < 3) return null;

  // Day numbers of YOUR local days (a 1am watch counts on that day, not yesterday in UTC).
  const dayNumOf = (iso) => {
    const [y, m, d] = localDate(iso).split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  };
  const todayNum = dayNumOf(localISODate());
  const windowStart = todayNum - PACE_WINDOW_DAYS;

  const minuteCount = {};
  for (const w of entries) {
    const min = w.at.slice(0, 16);
    minuteCount[min] = (minuteCount[min] || 0) + 1;
  }

  const seenBatch = new Set();
  const activeDays = new Set();
  let watchedInWindow = 0;
  let earliest = null;
  for (const w of entries) {
    const dn = dayNumOf(w.at);
    if (dn < windowStart) continue;
    const min = w.at.slice(0, 16);
    if (minuteCount[min] >= PACE_BATCH_MIN) {
      if (seenBatch.has(min)) continue; // collapse a bulk-import minute to 1
      seenBatch.add(min);
    }
    watchedInWindow += 1;
    activeDays.add(localDate(w.at));
    if (earliest === null || dn < earliest) earliest = dn;
  }

  // Trust a rate only with a few episodes across at least two separate days.
  if (activeDays.size < 2 || watchedInWindow < 3) return null;

  const spanDays = Math.max(1, todayNum - earliest);
  const perDay = watchedInWindow / spanDays;
  if (perDay <= 0) return null;

  const days = Math.ceil(left / perDay);
  if (days > 3650) return null; // slower than ~10 years out: not worth showing

  const date = new Date((todayNum + days) * 86400000).toISOString().slice(0, 10);
  return { days, date };
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export function setTmdbKey(key) {
  update((s) => {
    s.settings = { ...s.settings, tmdbKey: key.trim() };
  });
}

function toggleFollow__raw(id) {
  update((s) => {
    const show = s.shows[id];
    if (show) s.shows[id] = { ...show, followed: !show.followed };
  });
  markShowDirty(id);
}

// Drop / resume a show. `dropped` is stored as an explicit true/false (never
// deleted) so that cloud sync's "{...remote, ...local}" merge lets the latest
// choice on this device win; droppedAt is an ISO time, or null once resumed
// (null, never undefined — Firestore rejects undefined). Watch history,
// ratings and notes are untouched, and the show stays in the library.
// `at` (optional ISO string) lets Undo put the ORIGINAL drop date back.
function setShowDropped__raw(id, dropped, at) {
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    const when = typeof at === 'string' && at ? at : new Date().toISOString();
    s.shows[id] = { ...show, dropped: !!dropped, droppedAt: dropped ? when : null };
  });
  markShowDirty(id);
}

// ⋯ → Mark as finished, for a show TMDB still calls running though it has ended (finishCardLogic.js).
// A date when marked, null (never deleted) after "Not finished after all", so the sign-in merge's
// "{...remote, ...local}" keeps this device's latest choice, like `dropped`.
function setShowFinished__raw(id, on) {
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    s.shows[id] = { ...show, markedFinished: on ? new Date().toISOString() : null };
  });
  markShowDirty(id);
}

// ⋯ → Pin to the top of Up Next. Only one show is pinned: pinning one unpins the others.
// A date when pinned, null when not (never deleted, like markedFinished, so the sign-in merge keeps it).
function setShowPinned__raw(id, on) {
  const changed = [];
  update((s) => {
    if (!s.shows[id]) return;
    for (const [k, show] of Object.entries(s.shows)) {
      const want = k === id && on ? new Date().toISOString() : null;
      if (k === id || show.pinnedAt) { s.shows[k] = { ...show, pinnedAt: want }; changed.push(k); }
    }
  });
  changed.forEach(markShowDirty);
}

// Watching something is the clearest sign you're back on a dropped show, so
// marking an episode / a season, or logging a rewatch, resumes it (the show page
// offers an Undo). Un-marking never resumes. Returns the patch to spread into
// the show record — empty when the show isn't dropped.
const RESUME = { dropped: false, droppedAt: null };
const resumePatch = (show) => (show.dropped === true ? RESUME : {});

// Watching an episode also puts the show in your library. A show that was only on the
// watchlist (or only searched) used to stay un-followed after you ticked episodes, so it never
// showed on Shows or Up Next. Ticking now follows it and takes it off the watchlist, like
// "Start watching". Un-ticking never follows. Returns the patch to spread into the show record
// — empty when the show is already followed.
const FOLLOW = { followed: true, watchlist: false };
const followPatch = (show) => (show.followed === true ? {} : FOLLOW);

// One-time tidy-up for shows ticked before that rule existed: on the watchlist, not followed, and
// episodes already watched. Follows them, and syncs. Returns how many it fixed.
export function followWatchedShows() {
  const ids = Object.entries(getState().shows)
    .filter(([, sh]) => sh && sh.followed !== true && sh.watchlist === true && sh.watched && Object.keys(sh.watched).length > 0)
    .map(([id]) => id);
  if (!ids.length) return 0;
  update((s) => { for (const id of ids) s.shows[id] = { ...s.shows[id], ...FOLLOW }; });
  for (const id of ids) markShowDirty(id);
  return ids.length;
}

// Favourite a show (♥): it stays at the top of Shows and of Up Next's "Continue watching".
// Rides the show's own sync doc. Never stores `favourite: false` / undefined: removing it
// deletes the field.
function setFavourite__raw(id, on) {
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    const { favourite: _f, favAt: _a, ...rest } = show; // eslint-disable-line no-unused-vars
    s.shows[id] = on ? { ...rest, favourite: true, favAt: new Date().toISOString() } : rest;
  });
  markShowDirty(id);
}

function setShowRating__raw(id, raw) {
  // rating: 0 or 0.5–5 in half steps (like movies and episodes). 0 clears it. ratedAt records when you rated it (for the
  // "Recently rated" list). Rides the existing per-show sync doc.
  const rating = cleanRating(raw);
  update((s) => {
    const show = s.shows[id];
    if (show) {
      s.shows[id] = rating
        ? { ...show, rating, ratedAt: new Date().toISOString() }
        : { ...show, rating: 0 };
    }
  });
  markShowDirty(id);
}

function setShowPlatform__raw(id, platform) {
  // platform: a PlatformPicker id, or '' to clear. Rides the per-show doc.
  update((s) => {
    const show = s.shows[id];
    if (show) s.shows[id] = { ...show, platform: platform || '' };
  });
  markShowDirty(id);
}

export function setShowUpcoming(id, upcoming) {
  // upcoming: cached list of still-to-air episodes for the calendar/agenda,
  //   [{ s, e, name, air }] sorted-agnostic (the UI sorts). Populated from
  //   TMDB season details (see fetchUpcomingEpisodes in api/tmdb.js). Rides
  //   the per-show sync doc like any other field — no cloud.js change needed.
  update((s) => {
    const show = s.shows[id];
    if (show) s.shows[id] = { ...show, upcoming: upcoming || [], upcomingSynced: new Date().toISOString() };
  });
  markShowDirty(id);
}

export function setShowProviders(id, providers, link, free, region, buyRent = false) {
  // providers: cached subscription list [{ name, logo }] for the show detail
  //   "streaming in <region>" display; region: the country code it was checked for (stamped as
  //   providersRegion so a changed Region setting re-checks it; omitted = Australia); free: the free + ad-supported list (same shape),
  //   used by the "On my services" filter; link: the TMDB/JustWatch URL. Filled by the
  //   show page's Check, the Detect platforms action and the filter's background
  //   checks. Rides the per-show sync doc.
  update((s) => {
    const show = s.shows[id];
    if (show) {
      s.shows[id] = {
        ...show,
        providers: providers || [],
        providersFree: Array.isArray(free) ? free : [],
        providersLink: link || '',
        providersBuyRent: !!buyRent, // can be bought or rented here ("Buy or rent" instead of "All options")
        providersSynced: new Date().toISOString(),
        providersRegion: cleanRegion(region),
      };
    }
  });
  markShowDirty(id);
}

// The same availability cache for a PLANNED (watchlist) movie, so the Watchlist's "On my
// services" filter can use it. Only planned entries with this TMDB id are touched.
export function setMovieProviders(tmdbId, providers, link, free, region, buyRent = false) {
  if (tmdbId == null) return;
  let changed = false;
  const now = new Date().toISOString();
  update((s) => {
    s.movies = (s.movies || []).map((m) => {
      if (!m || m.tmdbId !== tmdbId || movieStatus(m) !== 'planned') return m;
      changed = true;
      return { ...m, providers: providers || [], providersFree: Array.isArray(free) ? free : [], providersLink: link || '', providersBuyRent: !!buyRent, providersSynced: now, providersRegion: cleanRegion(region) };
    });
  });
  if (changed) markMoviesDirty();
}

// The full release date for every viewing of a film that doesn't have one yet (films logged
// before it was saved). Filled in quietly when the film's sheet loads its TMDB details.
export function setMovieReleased(tmdbId, released) {
  if (tmdbId == null || !isDate(released)) return;
  let changed = false;
  update((s) => {
    s.movies = (s.movies || []).map((m) => {
      if (!m || m.tmdbId !== tmdbId || m.released === released) return m;
      changed = true;
      return { ...m, released };
    });
  });
  if (changed) markMoviesDirty();
}

// Genres for a movie saved before genres were stored (old entries, TV Time / Letterboxd imports),
// so "What should I watch tonight?" can match it to a mood and the Movies Genre filter can find it.
// Every entry with that TMDB id that has no genres yet gets them; saved genres are never replaced.
export function setMovieGenres(tmdbId, genres) {
  if (tmdbId == null || !Array.isArray(genres)) return;
  let changed = false;
  update((s) => {
    s.movies = (s.movies || []).map((m) => {
      if (!m || m.tmdbId !== tmdbId || Array.isArray(m.genres)) return m;
      changed = true;
      return { ...m, genres: genres.filter((g) => typeof g === 'string') };
    });
  });
  if (changed) markMoviesDirty();
}

export function setShowAnime(id, anime) {
  // anime: the AniList snapshot from animeLogic.normalizeMedia(), or null to
  //   unlink. Display-only — never touches watched/seasons/episode counts.
  //   Rides the per-show sync doc. Unlinking stores an explicit null rather
  //   than deleting the key: the cloud merge is { ...remote, ...local }, so a
  //   missing key would let the remote copy bring the link back.
  update((s) => {
    const show = s.shows[id];
    if (show) s.shows[id] = { ...show, anime: anime || null };
  });
  markShowDirty(id);
}

function deleteShow__raw(id) {
  // True delete: remove the record from local state now, and from Firestore on
  // the next sync flush (see cloud.js). Unlike unfollow, which only hides a
  // show, this leaves no lingering record behind on any device.
  update((s) => {
    delete s.shows[id];
  });
  markShowDeleted(id);
}

// ---------------------------------------------------------------------------
// Watchlist ("plan to watch"). `watchlist: true` is independent of
// `followed` — a show can be queued without being in the library yet.
// ---------------------------------------------------------------------------

function addShowToWatchlist__raw(details) {
  // details: TMDB /tv/{id} response. Same dedupe pattern as addShowFromTmdb:
  // if this show already exists (e.g. imported under a tvdb: key, or already
  // followed), flag the existing record instead of creating a duplicate.
  const existing = Object.entries(getState().shows).find(
    ([, s]) => s.tmdbId === details.id
  );
  const id = existing ? existing[0] : `tmdb:${details.id}`;
  update((s) => {
    if (s.shows[id]) {
      s.shows[id] = { ...s.shows[id], watchlist: true };
      return;
    }
    s.shows[id] = {
      tmdbId: details.id,
      name: details.name,
      followed: false,
      watchlist: true,
      watched: {},
      addedAt: new Date().toISOString(),
      ...tmdbFields(details),
    };
  });
  clearTombstone(id); // deliberately (re-)adding lifts any delete tombstone
  markShowDirty(id);
}

function toggleWatchlist__raw(id) {
  update((s) => {
    const show = s.shows[id];
    if (show) s.shows[id] = { ...show, watchlist: !show.watchlist };
  });
  markShowDirty(id);
}

function startWatchingShow__raw(id) {
  // Promote a watchlist show into the library (Up Next / Shows tab).
  update((s) => {
    const show = s.shows[id];
    if (show) s.shows[id] = { ...show, followed: true, watchlist: false };
  });
  markShowDirty(id);
}

// airDate (optional 'YYYY-MM-DD'): the episode's air date when the caller knows it (the show
// page's season list). A watch on the air day or the next one saves `air` ("Watch it Hot" badge).
function markEpisode__raw(id, season, episode, runtimeMin, watched = true, airDate) {
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    const map = { ...(show.watched || {}) };
    const k = epKey(season, episode);
    if (watched) {
      const at = new Date().toISOString();
      map[k] = map[k] || { at, min: runtimeMin || show.runtimeMin || null, n: 1, ...hotPatch(show, season, episode, at, airDate) };
    } else {
      delete map[k];
    }
    s.shows[id] = { ...show, watched: map, ...(watched ? { ...resumePatch(show), ...followPatch(show) } : {}) };
  });
  markShowDirty(id);
}

// `at` (optional ISO string) is when the NEWLY marked episodes were really watched;
// without it they are stamped "now". A chosen date is also remembered as a hand-set
// date (`fixedAt`) so it beats a plain "now" stamp from another device when synced.
const validIso = (s) => typeof s === 'string' && s !== '' && !isNaN(Date.parse(s));

function markSeason__raw(id, season, episodes, watched = true, at) {
  const when = watched && validIso(at) ? at : null;
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    const map = { ...(show.watched || {}) };
    for (const ep of episodes) {
      const k = epKey(season, ep.episode_number);
      if (watched) {
        const at = when || new Date().toISOString();
        map[k] = map[k] || {
          at,
          min: ep.runtime || show.runtimeMin || null,
          n: 1,
          ...(when ? { fixedAt: new Date().toISOString() } : {}),
          ...hotPatch(show, season, ep.episode_number, at, ep.air_date), // a whole season dropped today, watched today
        };
      } else {
        delete map[k];
      }
    }
    s.shows[id] = { ...show, watched: map, ...(watched && episodes.length ? { ...resumePatch(show), ...followPatch(show) } : {}) };
  });
  markShowDirty(id);
}

// Correct WHEN episodes were watched (e.g. a show logged today that you really saw in
// 2023). Only the date changes: the rewatch count, minutes and notes are untouched.
// Returns { key: previous values } for the entries it changed so the caller can offer
// Undo. Every corrected entry is stamped `fixedAt`, which makes the correction win
// over an older copy of the same episode on another device (see watchedMerge.js).
function setWatchDates__raw(id, keys, at) {
  const prev = {};
  if (!validIso(at)) return prev;
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    const map = { ...(show.watched || {}) };
    const stamp = new Date().toISOString();
    for (const k of keys) {
      const w = map[k];
      if (!w || typeof w !== 'object') continue;
      prev[k] = { at: typeof w.at === 'string' ? w.at : null, fixedAt: typeof w.fixedAt === 'string' ? w.fixedAt : null };
      map[k] = { ...w, at, fixedAt: stamp };
    }
    s.shows[id] = { ...show, watched: map };
  });
  if (Object.keys(prev).length) markShowDirty(id);
  return prev;
}

// Undo for setWatchDates. Counts as a newer correction (fresh `fixedAt`), so the undo
// also wins over the corrected copy on a device that was offline at the time.
export function restoreWatchDates(id, prev) {
  update((s) => {
    const show = s.shows[id];
    if (!show || !prev || typeof prev !== 'object') return;
    const map = { ...(show.watched || {}) };
    const stamp = new Date().toISOString();
    for (const [k, p] of Object.entries(prev)) {
      const w = map[k];
      if (!w || !p || typeof p !== 'object') continue;
      const e = { ...w, fixedAt: stamp };
      if (typeof p.at === 'string' && p.at) e.at = p.at; else delete e.at;
      map[k] = e;
    }
    s.shows[id] = { ...show, watched: map };
  });
  markShowDirty(id);
}

// Log an extra watch of an episode you've already seen. markEpisode/markSeason
// are deliberately no-ops on an already-watched episode (map[k] || {...}), so
// this is the only path that bumps the count. `n` is a running total, not a
// per-date history (that's the movies model instead — each movie rewatch is
// its own array entry with its own date) — so Episodes watched / Hours of TV /
// Most watched shows all correctly include every rewatch (they already read
// `n`), but Habits/the activity heatmap only see the most recent watch date,
// since that's all a single map entry can hold. `at` (the FIRST watch) is never changed;
// the latest viewing goes in `last`, shown as "· last <date>" on the episode row.
// Returns a copy of the entry as it was BEFORE this watch (null when there was none), so the
// caller can offer Undo through undoEpisodeRewatch.
// ---------------------------------------------------------------------------
// Rewatch mode (components/rewatchModeLogic.js): watch a show again from the start, keeping
// the dates you first watched each episode.
// Put a show record back exactly as it was (Undo for a rewatch tick, which may also have ended the round).
export function replaceShow(id, record) {
  if (!record || !state.shows[id]) return;
  update((s) => { s.shows[id] = record; });
  markShowDirty(id);
}
function startRewatch__raw(id) {
  update((s) => { if (s.shows[id]) s.shows[id] = Rewatch.startRewatch(s.shows[id], new Date().toISOString()); });
  markShowDirty(id);
}
function endRewatch__raw(id) {
  update((s) => { if (s.shows[id]) s.shows[id] = Rewatch.endRewatch(s.shows[id], new Date().toISOString()); });
  markShowDirty(id);
}
// Tick / untick an episode in the round. When that completes the round, it ends by itself.
// Returns { finished: true } when it did.
function markRewatchEpisode__raw(id, season, episode, on = true, runtimeMin = null) {
  let finished = false;
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    const now = new Date().toISOString();
    let next = Rewatch.markInRound(show, season, episode, on, now, runtimeMin);
    if (on && Rewatch.roundComplete(next, localISODate())) { next = Rewatch.endRewatch(next, now); finished = true; }
    s.shows[id] = on ? { ...next, ...followPatch(next) } : next;
  });
  markShowDirty(id);
  return { finished };
}

function logEpisodeRewatch__raw(id, season, episode, runtimeMin) {
  let prev = null;
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    const map = { ...(show.watched || {}) };
    const k = epKey(season, episode);
    const existing = map[k];
    prev = existing ? { ...existing } : null;
    map[k] = existing
      ? { ...existing, last: new Date().toISOString(), n: (existing.n || 1) + 1, min: runtimeMin || existing.min } // `at` (first watch) is kept
      : { at: new Date().toISOString(), min: runtimeMin || show.runtimeMin || null, n: 1 };
    const next = { ...show, watched: map, ...resumePatch(show), ...followPatch(show) };
    // The previous "+1" date is not `last` any more: keep it so that viewing stays in its own year (oldViews.js).
    const ov = existing && typeof existing.last === 'string' ? addOldView(show.oldViews, k, existing.last) : undefined;
    if (ov) next.oldViews = ov;
    s.shows[id] = next;
  });
  markShowDirty(id);
  return prev;
}

// Undo for logEpisodeRewatch: put the episode back exactly as it was before that one extra
// watch (count, date and minutes), so the earlier watches stay. With no previous entry the
// episode is un-marked again. Does nothing when the episode is no longer marked (it was
// un-marked in the meantime). Returns whether anything changed.
export function undoEpisodeRewatch(id, season, episode, prev) {
  let done = false;
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    const k = epKey(season, episode);
    if (!show.watched || !show.watched[k]) return;
    const map = { ...show.watched };
    if (prev && typeof prev === 'object') map[k] = { ...prev };
    else delete map[k];
    const next = { ...show, watched: map };
    // Undo of a second "+1": that +1 had saved the older `last` in oldViews; take it out again (it is `last` once more).
    if (prev && typeof prev.last === 'string' && show.oldViews) {
      const ov = removeOldView(show.oldViews, k, prev.last);
      if (ov) next.oldViews = ov; else delete next.oldViews;
    }
    s.shows[id] = next;
    done = true;
  });
  if (done) markShowDirty(id);
  return done;
}

function addShowFromTmdb__raw(details) {
  // details: TMDB /tv/{id} response
  // If a show with this TMDB id already exists (e.g. imported from TV Time
  // under a tvdb: key and synced), follow that record instead of duplicating.
  const existing = Object.entries(getState().shows).find(
    ([, s]) => s.tmdbId === details.id
  );
  const id = existing ? existing[0] : `tmdb:${details.id}`;
  update((s) => {
    if (s.shows[id]) {
      s.shows[id] = { ...s.shows[id], followed: true };
      return;
    }
    s.shows[id] = {
      tmdbId: details.id,
      name: details.name,
      followed: true,
      watched: {},
      addedAt: new Date().toISOString(),
      ...tmdbFields(details),
    };
  });
  clearTombstone(id); // deliberately (re-)adding lifts any delete tombstone
  markShowDirty(id);
}

export function tmdbFields(d) {
  return {
    tmdbId: d.id,
    poster: d.poster_path || null,
    backdrop: d.backdrop_path || null,
    status: d.status || null,
    totalEpisodes: d.number_of_episodes || null,
    genres: (d.genres || []).map((g) => g.name),
    seasons: (d.seasons || [])
      .filter((x) => x.season_number > 0)
      .map((x) => ({ n: x.season_number, count: x.episode_count, air: x.air_date || null })),
    runtimeMin: (d.episode_run_time && d.episode_run_time[0]) || null,
    // The newest aired episode: right after a drop, this is the episode you're about to tick
    // ("Watch it Hot" needs its air date).
    lastAir: d.last_episode_to_air && d.last_episode_to_air.air_date
      ? { date: d.last_episode_to_air.air_date, season: d.last_episode_to_air.season_number, episode: d.last_episode_to_air.episode_number }
      : null,
    nextAir: d.next_episode_to_air
      ? {
          date: d.next_episode_to_air.air_date,
          season: d.next_episode_to_air.season_number,
          episode: d.next_episode_to_air.episode_number,
          name: d.next_episode_to_air.name,
        }
      : null,
    lastSynced: new Date().toISOString(),
  };
}

export function applyTmdbDetails(id, details) {
  update((s) => {
    const show = s.shows[id];
    if (!show) return;
    s.shows[id] = { ...show, ...tmdbFields(details) };
  });
  markShowDirty(id);
}

// The show page already downloads TMDB's /tv details (About, cast). Those also say whether the show
// has ended, how many episodes it has, and what airs next: save them when one of them changed, so a
// show TMDB now calls "Ended" stops saying "Returning Series" (before, only the first sync saved
// them). Nothing changed = no write, no upload. Returns true when it saved.
export function refreshTmdbFields(id, details) {
  const show = state.shows[id];
  if (!show || !details || details.id == null || details.id !== show.tmdbId) return false;
  if (!details.status || !(details.number_of_episodes > 0)) return false; // a partial answer must never blank saved data
  const fresh = tmdbFields(details);
  if (Object.keys(fresh).every((k) => k === 'lastSynced' || sameValue(show[k] ?? null, fresh[k]))) return false;
  applyTmdbDetails(id, details);
  return true;
}

// ---------------------------------------------------------------------------
// Import from the converter's JSON
// ---------------------------------------------------------------------------

// Restore a WatchNext backup file (what "Download backup" writes). ADDITIVE: it
// brings back what's missing and never deletes or overwrites what you have (see
// backupMerge.js). Restored shows are marked for cloud sync and any delete
// tombstone for them is lifted — like re-importing, restoring is deliberate.
// Set (or clear) this year's targets. patch: { episodes?, movies?, hours? }: a number sets one,
// null/0 removes it. Stamped with the time so the newest edit wins between devices.
export function setYearGoal(year, patch) {
  update((s) => {
    s.goals = setGoal(s.goals, year, patch, new Date().toISOString());
  });
  markGoalsDirty();
}

// Goals that arrived from the cloud (at sign-in, or live from another device). The most recently
// changed copy of each year wins. Returns true when THIS device holds something the cloud copy
// doesn't (so the caller should push it up).
export function applyRemoteGoals(remote) {
  const merged = mergeGoals(remote, state.goals);
  if (!sameGoals(merged, state.goals)) update((s) => { s.goals = merged; });
  const push = !sameGoals(merged, remote);
  if (push) markGoalsDirty();
  return push;
}

// Discover's "Not interested": hide a suggested title (on=true) or show it again (on=false).
// item: { kind: 'tv'|'movie', id, name, poster, year, g }. Stamped so the newest choice wins
// between devices, like goals.
function setDiscoverHidden__raw(item, on) {
  update((s) => {
    s.hidden = setHidden(s.hidden, item, on, new Date().toISOString());
  });
  markHiddenDirty();
}

// "Not interested" picks that arrived from the cloud. Same rules as applyRemoteGoals: the newer
// change per title wins; returns true when this device holds something the cloud copy lacks.
export function applyRemoteHidden(remote) {
  const merged = mergeHidden(remote, state.hidden);
  if (!sameHidden(merged, state.hidden)) update((s) => { s.hidden = merged; });
  const push = !sameHidden(merged, remote);
  if (push) markHiddenDirty();
  return push;
}

// ---------------------------------------------------------------------------
// Custom lists ("Ramadan watch", "Watch with friends"). All the rules live in
// components/listsLogic.js; these just apply them, stamp the time and queue a sync.
const nowIso = () => new Date().toISOString();
function changeLists(fn) {
  const before = state.lists;
  const next = fn(Lists.sanitizeLists(before), nowIso());
  if (Lists.sameLists(next, before)) return false;
  update((s) => { s.lists = next; });
  markListsDirty();
  return true;
}
// Returns the new list's id (null if the name is empty or you have too many lists).
function createList__raw(name) {
  let id = null;
  changeLists((l, now) => { const r = Lists.createList(l, name, now); id = r.id; return r.lists; });
  return id;
}
const renameList__raw = (id, name) => changeLists((l, now) => Lists.renameList(l, id, name, now));
const deleteList__raw = (id) => changeLists((l, now) => Lists.deleteList(l, id, now));
const addToList__raw = (id, item) => changeLists((l, now) => Lists.addItem(l, id, item, now));
const removeFromList__raw = (id, key) => changeLists((l, now) => Lists.removeItem(l, id, key, now));
export const moveInList = (id, key, dir) => changeLists((l, now) => Lists.moveItem(l, id, key, dir, now));

// Lists that arrived from the cloud: per list the newer change wins. Returns true when this
// device holds something the cloud copy lacks (so it should push).
export function applyRemoteLists(remote) {
  const merged = Lists.mergeLists(remote, state.lists);
  if (!Lists.sameLists(merged, state.lists)) update((s) => { s.lists = merged; });
  const push = !Lists.sameLists(merged, remote);
  if (push) markListsDirty();
  return push;
}

// ---------------------------------------------------------------------------
// People you follow (actors, directors, writers). Rules in components/peopleLogic.js.
function changePeople(fn) {
  const before = state.people;
  const next = fn(People.sanitizePeople(before), new Date().toISOString());
  if (People.samePeople(next, before)) return false;
  update((s) => { s.people = next; });
  markPeopleDirty();
  return true;
}
// person: { id, name, profile }
export const followPerson = (person, on = true) => changePeople((p, now) => People.setFollow(p, person, on, now));
// Close one title in the "new from people you follow" banner.
export const dismissPersonTitle = (personId, titleKey) => changePeople((p, now) => People.dismiss(p, personId, titleKey, now));
export function applyRemotePeople(remote) {
  const merged = People.mergePeople(remote, state.people);
  if (!People.samePeople(merged, state.people)) update((s) => { s.people = merged; });
  const push = !People.samePeople(merged, remote);
  if (push) markPeopleDirty();
  return push;
}

// Discover put these titles on screen (items: [{ key, name }]). Only the first time counts: the
// date a title was FIRST seen is kept. Returns true when something new was logged.
export function recordDiscoverSeen(items, nowIso = new Date().toISOString()) {
  const next = recordShown(state.seenLog, items, nowIso);
  if (sameLog(next, state.seenLog)) return false;
  update((s) => { s.seenLog = next; });
  markSeenDirty();
  return true;
}

// An anime pick was added as a TMDB show: count it as that show (see relinkShown).
export function relinkDiscoverSeen(fromKey, toKey) {
  const next = relinkShown(state.seenLog, fromKey, toKey);
  if (sameLog(next, state.seenLog)) return false;
  update((s) => { s.seenLog = next; });
  markSeenDirty();
  return true;
}

// The hit log from the cloud: union with this device's (earliest date per title). Returns true
// when this device holds something the cloud copy lacks, so it gets pushed back up.
export function applyRemoteSeen(remote) {
  const merged = mergeLog(remote, state.seenLog);
  if (!sameLog(merged, state.seenLog)) update((s) => { s.seenLog = merged; });
  const push = !sameLog(merged, remote);
  if (push) markSeenDirty();
  return push;
}

export function restoreBackup(json) {
  const r = mergeBackup(state, json); // throws if the file isn't a backup
  update((s) => {
    s.shows = r.shows;
    s.movies = r.movies;
    s.goals = r.goals;
    s.hidden = r.hidden;
    s.lists = r.lists;
    s.people = r.people;
    s.seenLog = r.seenLog;
  });
  if (r.peopleChanged) markPeopleDirty();
  if (r.goalsChanged) markGoalsDirty();
  if (r.listsChanged) markListsDirty();
  if (r.hiddenChanged) markHiddenDirty();
  if (r.seenChanged) markSeenDirty();
  r.touchedIds.forEach(markShowDirty);
  r.touchedIds.forEach(clearTombstone);
  if (r.moviesChanged) markMoviesDirty();
  return r.summary;
}

export function importTvTime(json) {
  let shows = 0;
  let watches = 0;
  const touchedIds = [];
  update((s) => {
    for (const src of json.shows || []) {
      const id = `tvdb:${src.tvdbId}`;
      touchedIds.push(id);
      const existing = s.shows[id] || {
        tvdbId: src.tvdbId,
        name: src.name,
        followed: false,
        watched: {},
      };
      const map = { ...existing.watched };
      for (const w of src.watches || []) {
        const k = epKey(w.season, w.episode);
        if (map[k]) {
          map[k] = { ...map[k], n: (map[k].n || 1) + (w.rewatch ? 1 : 0) };
        } else {
          map[k] = { at: w.watchedAt, min: w.runtimeMin, n: 1 };
          watches++;
        }
      }
      s.shows[id] = {
        ...existing,
        name: src.name || existing.name,
        followed: existing.followed || !!src.followed,
        watched: map,
      };
      shows++;
    }
    const seen = new Set(s.movies.map((m) => `${m.name}|${m.watchedAt}`));
    for (const m of json.movies || []) {
      const k = `${m.name}|${m.watchedAt}`;
      if (!seen.has(k)) {
        s.movies = [...s.movies, m];
        seen.add(k);
      }
    }
  });
  touchedIds.forEach(markShowDirty);
  touchedIds.forEach(clearTombstone); // re-importing a show lifts its tombstone
  if ((json.movies || []).length) markMoviesDirty();
  return { shows, watches };
}

// Letterboxd import: add entries without duplicating or deleting anything.
// Returns { added, skipped }.
export function importLetterboxd(entries) {
  let res = { added: 0, skipped: 0 };
  update((s) => {
    const r = mergeLetterboxd(s.movies, entries);
    s.movies = r.movies;
    res = { added: r.added, skipped: r.skipped, updated: r.updated || 0 };
  });
  if (res.added || res.updated) markMoviesDirty();
  return res;
}

export function resetAll() {
  clearActivity();
  state = empty();
  if (movieTombs.length) { movieTombs = []; persistMovieTombs(); }
  commit();
}

// Another device wiped the whole account: clear the shows and movies here but
// keep this device's own settings (its TMDB key), and drop any queued uploads so
// nothing stale is pushed back up. Tombstones are left alone.
export function wipeLibrary() {
  clearActivity();
  state = { ...empty(), settings: state.settings };
  commit();
  dirtyShows = new Set();
  dirtyMovies = false;
  dirtyGoals = false;
  dirtyHidden = false;
  dirtyLists = false;
  dirtyPeople = false;
  dirtySeen = false;
  deletedShows = new Set();
}

// ---------------------------------------------------------------------------
// Movie mutations. Movies are a flat list: imported TV Time entries have just
// name/watchedAt/runtimeMin; movies added in-app (or matched later) also carry
// tmdbId, poster and year.
// ---------------------------------------------------------------------------

// Movies added before the watchlist feature have no `status` field at all —
// treat that as 'watched' everywhere so existing entries keep showing up
// exactly as before.
export const movieStatus = (m) => m.status || 'watched';

function addMovieWatched__raw(details, force = false) {
  // details: TMDB /movie/{id} response
  // force = true logs another watch (a rewatch) as its own dated entry.
  update((s) => {
    const idx = s.movies.findIndex((m) => m.tmdbId === details.id);
    if (idx !== -1 && !force) {
      const existing = s.movies[idx];
      if (movieStatus(existing) === 'planned') {
        // It was queued on the watchlist — promote it instead of a no-op,
        // so "Watched it" from search always does something sensible.
        s.movies = s.movies.map((m, i) =>
          i === idx
            ? { ...m, status: 'watched', watchedAt: new Date().toISOString() }
            : m
        );
      }
      return;
    }
    s.movies = [
      ...s.movies,
      {
        tmdbId: details.id,
        name: details.title,
        status: 'watched',
        watchedAt: new Date().toISOString(),
        runtimeMin: details.runtime || null,
        poster: details.poster_path || null,
        year: (details.release_date || '').slice(0, 4) || null,
        released: isDate(details.release_date) ? details.release_date : null, // full date ("Hot Ticket" badge)
        genres: (details.genres || []).map((g) => g.name),
      },
    ];
  });
  markMoviesDirty();
}

function addMovieToWatchlist__raw(details) {
  // details: TMDB /movie/{id} response. Queued, not watched — no watchedAt.
  update((s) => {
    const already = s.movies.some((m) => m.tmdbId === details.id);
    if (already) return;
    s.movies = [
      ...s.movies,
      {
        tmdbId: details.id,
        name: details.title,
        status: 'planned',
        addedAt: new Date().toISOString(),
        runtimeMin: details.runtime || null,
        poster: details.poster_path || null,
        year: (details.release_date || '').slice(0, 4) || null,
        released: isDate(details.release_date) ? details.release_date : null, // full date ("Hot Ticket" badge)
        genres: (details.genres || []).map((g) => g.name),
      },
    ];
  });
  markMoviesDirty();
}

function markPlannedMovieWatched__raw(index) {
  update((s) => {
    s.movies = s.movies.map((m, i) =>
      i === index
        ? { ...m, status: 'watched', watchedAt: new Date().toISOString() }
        : m
    );
  });
  markMoviesDirty();
}

// Episode note/reaction. Stored in show.notes (a map keyed "SxE"), NOT in
// show.watched, so un-marking an episode never deletes what you wrote. An empty
// note removes the key (and the whole map when it was the last) — never undefined.
function setEpisodeNote__raw(showId, epKey, input) {
  if (!state.shows[showId]) return;
  update((s) => {
    const show = s.shows[showId];
    s.shows[showId] = withNotes(show, setNoteIn(show.notes, epKey, input, new Date().toISOString()));
  });
  markShowDirty(showId);
}
// Episode rating (0.5–5, half stars; 0 removes it). Stored in show.epRatings keyed "SxE",
// beside notes and NOT inside show.watched, so un-marking an episode keeps its rating.
// `title` is remembered so "Best episode" can name it without asking TMDB again.
function setEpisodeRating__raw(showId, epKey, rating, title) {
  if (!state.shows[showId]) return;
  update((s) => {
    const show = s.shows[showId];
    s.shows[showId] = withEpRatings(show, setRatingIn(show.epRatings, epKey, rating, title, new Date().toISOString()));
  });
  markShowDirty(showId);
}
// Movie thoughts live on the watch entry itself (react + note), so each viewing
// — including a rewatch — has its own. Rides the existing movies sync doc.
function setMovieNote__raw(index, input) {
  update((s) => {
    s.movies = s.movies.map((m, i) => (i === index ? withMovieNote(m, input) : m));
  });
  markMoviesDirty();
}
function setMovieRating__raw(index, rating) {
  // rating: 0–5. 0 clears it. ratedAt records when you rated it. Rides the
  // existing movies sync doc.
  update((s) => {
    s.movies = s.movies.map((m, i) =>
      i === index
        ? (rating ? { ...m, rating, ratedAt: new Date().toISOString() } : { ...m, rating: 0 })
        : m
    );
  });
  markMoviesDirty();
}

function setMoviePlatform__raw(index, platform) {
  update((s) => {
    s.movies = s.movies.map((m, i) =>
      i === index ? { ...m, platform: platform || '' } : m
    );
  });
  markMoviesDirty();
}

function removeMovie__raw(index) {
  update((s) => {
    s.movies = s.movies.filter((_, i) => i !== index);
  });
  markMoviesDirty();
}

function updateMovie__raw(index, patch) {
  update((s) => {
    s.movies = s.movies.map((m, i) => (i === index ? { ...m, ...patch } : m));
  });
  markMoviesDirty();
}

// Several movie entries at once: patches = [{ index, patch }] (Settings → Old movie names).
function updateMovies__raw(patches) {
  const byIndex = new Map((Array.isArray(patches) ? patches : []).filter((p) => p && Number.isInteger(p.index) && p.patch).map((p) => [p.index, p.patch]));
  if (!byIndex.size) return 0;
  update((s) => {
    s.movies = s.movies.map((m, i) => (byIndex.has(i) ? { ...m, ...byIndex.get(i) } : m));
  });
  markMoviesDirty();
  return byIndex.size;
}

// ---------------------------------------------------------------------------
// Activity log with Undo (Settings → Activity). Rules in components/activityLogic.js.
// Every change you make through the functions wrapped below is recorded (only what
// changed); background refreshes, sync from other devices, imports and restores are not.
// Kept on THIS device only. An undo is itself a normal change, so it syncs like any other.
let activity = (() => {
  try { return Activity.cleanLog(JSON.parse(localStorage.getItem(Activity.LOG_KEY))); } catch (e) { return []; }
})();
const activityListeners = new Set();
function saveActivity() {
  for (let tries = 0; tries < 4; tries++) {
    try { localStorage.setItem(Activity.LOG_KEY, JSON.stringify(activity)); break; } catch (e) {
      activity = activity.slice(0, Math.floor(activity.length / 2)); // storage full: keep the newer half
    }
  }
  activityListeners.forEach((fn) => fn(activity));
}
export const getActivity = () => activity;
export function subscribeActivity(fn) {
  activityListeners.add(fn);
  return () => activityListeners.delete(fn);
}
export function clearActivity() {
  if (!activity.length) return;
  activity = [];
  saveActivity();
}

let logDepth = 0;
// Wrap a change so it is recorded. `label` is the text ("Watched S1E2"), or a function of
// (args, stateBefore, stateAfter, result). A change made inside another one is part of it.
function logged(fn, label) {
  return (...args) => {
    if (logDepth) return fn(...args);
    const before = state;
    logDepth++;
    let r;
    try { r = fn(...args); } finally { logDepth--; }
    if (state !== before) {
      try {
        const what = typeof label === 'function' ? label(args, before, state, r) : label;
        const e = Activity.makeEntry(what, before, state, new Date().toISOString());
        if (e) { activity = Activity.addEntry(activity, e); saveActivity(); }
      } catch (err) {
        console.error('Activity log failed', err); // never let the log break a change
      }
    }
    return r;
  };
}

// Undo one entry. force: undo even though you changed the same thing again later.
// -> { ok: true } | { ok: false, reason: 'gone' | 'undone' | 'changed' }
function undoActivity__raw(entryId, force = false) {
  const e = activity.find((x) => x.id === entryId);
  if (!e) return { ok: false, reason: 'gone' };
  const st = Activity.status(e, state);
  if (st === 'undone') return { ok: false, reason: 'undone' };
  if (st === 'changed' && !force) return { ok: false, reason: 'changed' };
  const r = Activity.undo(state, e, new Date().toISOString());
  update((s) => { s.shows = r.shows; s.movies = r.movies; s.lists = r.lists; s.hidden = r.hidden; });
  for (const id of r.touched.shows) {
    if (r.touched.revived.has(id)) { clearTombstone(id); deletedShows.delete(id); }
    markShowDirty(id);
  }
  for (const id of r.touched.deleted) markShowDeleted(id);
  if (r.touched.movies) markMoviesDirty();
  if (r.touched.lists) markListsDirty();
  if (r.touched.hidden) markHiddenDirty();
  return { ok: true };
}
// Bring back first watch dates from a backup (components/firstDatesLogic.js).
// plan: planFirstDates(...). Returns how many episodes changed. Undo: Settings → Activity.
function restoreFirstDates__raw(plan) {
  const now = new Date().toISOString();
  let changed = 0;
  update((s) => {
    for (const p of plan || []) {
      const show = s.shows[p.id];
      if (!show) continue;
      const next = applyFirstDates(show, p.eps, now);
      for (const e of p.eps) if (next.watched[e.key] !== show.watched[e.key]) changed++;
      s.shows[p.id] = next;
    }
  });
  for (const p of plan || []) markShowDirty(p.id);
  return changed;
}
export const restoreFirstDates = logged(restoreFirstDates__raw, (args, b, a, n) => `Brought back ${n} first watch date${n === 1 ? '' : 's'} from a backup`);

export const undoActivity = logged(undoActivity__raw, ([id]) => {
  const e = activity.find((x) => x.id === id);
  return `Undid “${e ? e.what : 'a change'}”`;
});
export const toggleFollow = logged(toggleFollow__raw, ([id], b, a) => (a.shows[id] && a.shows[id].followed ? 'Followed' : 'Unfollowed'));
export const setShowDropped = logged(setShowDropped__raw, ([, d]) => (d ? 'Dropped the show' : 'Back to watching'));
export const setShowPinned = logged(setShowPinned__raw, ([, on]) => (on ? 'Pinned to the top of Up Next' : 'Unpinned'));
export const setShowFinished = logged(setShowFinished__raw, ([, on]) => (on ? 'Marked as finished' : 'Not finished after all'));
export const setFavourite = logged(setFavourite__raw, ([, on]) => (on ? 'Added to favourites ♥' : 'Removed from favourites'));
export const setShowRating = logged(setShowRating__raw, ([id], b, a) => (a.shows[id] && a.shows[id].rating ? `Rated ${a.shows[id].rating}★` : 'Removed your rating'));
export const setShowPlatform = logged(setShowPlatform__raw, ([, p]) => (p ? 'Changed where you watch' : 'Cleared where you watch'));
export const deleteShow = logged(deleteShow__raw, 'Deleted from library');
export const addShowToWatchlist = logged(addShowToWatchlist__raw, 'Added to watchlist');
export const toggleWatchlist = logged(toggleWatchlist__raw, ([id], b, a) => (a.shows[id] && a.shows[id].watchlist ? 'Added to watchlist' : 'Removed from watchlist'));
export const startWatchingShow = logged(startWatchingShow__raw, 'Started watching');
export const markEpisode = logged(markEpisode__raw, ([, s, e, , w = true]) => `${w ? 'Watched' : 'Unwatched'} ${Activity.epCode(s, e)}`);
export const markSeason = logged(markSeason__raw, ([, s, eps, w = true]) => `${w ? 'Marked' : 'Unmarked'} season ${s}${eps && eps.length ? ` (${eps.length} episode${eps.length === 1 ? '' : 's'})` : ''}`);
export const setWatchDates = logged(setWatchDates__raw, ([, keys]) => `Changed the watch date of ${(keys || []).length === 1 ? Activity.epCodeOfKey(keys[0]) : `${(keys || []).length} episodes`}`);
export const startRewatch = logged(startRewatch__raw, 'Started a rewatch');
export const endRewatch = logged(endRewatch__raw, 'Ended the rewatch');
export const markRewatchEpisode = logged(markRewatchEpisode__raw, ([, s, e, on = true]) => (on ? `Rewatched ${Activity.epCode(s, e)}` : `Unticked ${Activity.epCode(s, e)} in the rewatch`));
export const logEpisodeRewatch = logged(logEpisodeRewatch__raw, ([, s, e]) => `+1 watch of ${Activity.epCode(s, e)}`);
export const addShowFromTmdb = logged(addShowFromTmdb__raw, 'Added to library');
export const setDiscoverHidden = logged(setDiscoverHidden__raw, ([, on]) => (on ? 'Not interested (Discover)' : 'Shown again in Discover'));
export const createList = logged(createList__raw, 'Created the list');
export const renameList = logged(renameList__raw, 'Renamed the list');
export const deleteList = logged(deleteList__raw, 'Deleted the list');
export const addToList = logged(addToList__raw, ([, item]) => `Added ${(item && item.name) || 'a title'}`);
export const removeFromList = logged(removeFromList__raw, ([id, key], b) => { const l = (b.lists || {})[id]; const it = l && (l.items || []).find((x) => x.key === key); return `Removed ${(it && it.name) || 'a title'}`; });
export const addMovieWatched = logged(addMovieWatched__raw, 'Logged as watched');
export const addMovieToWatchlist = logged(addMovieToWatchlist__raw, 'Added to watchlist');
export const markPlannedMovieWatched = logged(markPlannedMovieWatched__raw, 'Watched (from your watchlist)');
export const setEpisodeNote = logged(setEpisodeNote__raw, ([, k]) => `Note on ${Activity.epCodeOfKey(k)}`);
export const setEpisodeRating = logged(setEpisodeRating__raw, ([, k, r]) => (r ? `Rated ${Activity.epCodeOfKey(k)} ${r}★` : `Removed rating of ${Activity.epCodeOfKey(k)}`));
export const setMovieNote = logged(setMovieNote__raw, 'Edited the note');
export const setMovieRating = logged(setMovieRating__raw, ([, r]) => (r ? `Rated ${r}★` : 'Removed your rating'));
export const setMoviePlatform = logged(setMoviePlatform__raw, 'Changed where you watched');
export const removeMovie = logged(removeMovie__raw, 'Deleted');
export const updateMovie = logged(updateMovie__raw, 'Edited (date or details)');
export const updateMovies = logged(updateMovies__raw, ([p]) => `Used the newest film names (${(p || []).length})`);
export const applyCurrentMovieName = logged(updateMovie__raw, 'Used the current film name');
