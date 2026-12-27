// The real cloud-sync engine. This module is never imported statically —
// cloud.js loads it with a dynamic import() the first time cloud sync is
// actually needed (app mount, if a Firebase config is present; or a sign-in
// click). That import() boundary is what makes Rollup put firebase/auth and
// firebase/firestore in their own chunk instead of the main bundle. Keep it
// that way: don't add a static `import ... from './cloudEngine.js'` anywhere.
//
// Design: localStorage stays the source of truth for instant, offline-first
// reads and writes (see store/db.js). This module mirrors it to Firestore:
//   - pulls remote data down and merges it into the local store on sign-in
//   - listens for remote changes (from other devices) and applies them locally
//   - watches the local store for changes and pushes only what changed
//     ("dirty" show ids / movies, tracked in db.js) up to Firestore
//
// Merging watched episodes is a union (if either device marked an episode
// watched, it stays watched) rather than a last-write-wins overwrite, since
// that matches how a single person actually uses two devices.

import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, hasFirebaseConfig } from '../firebase.js';
import { getState, update, takeDirty, markShowDirty, markMoviesDirty, markGoalsDirty, markHiddenDirty, markSeenDirty, queueShowDelete, clearTombstone, clearAllTombstones, isTombstoned, resetAll, wipeLibrary, addWipeTombstones, applyRemoteGoals, applyRemoteHidden, applyRemoteSeen, getMovieTombs, setMovieTombs, applyRemoteLists, markListsDirty, applyRemotePeople, markPeopleDirty } from './db.js';
import { sanitizePeople } from '../components/peopleLogic.js';
import { sanitizeLists } from '../components/listsLogic.js';
import { mergeRemoteMovies } from './movieTombsLogic.js';
import { OWNER_KEY, readOwner, ownerRecord, libraryCounts, switchDecision } from './accountSwitch.js';
import { sanitizeGoals } from '../components/goalsLogic.js';
import { sanitizeHidden } from '../components/hiddenLogic.js';
import { sanitizeLog } from '../components/hitLogic.js';
import { cleanEmail } from './accountEmail.js';
import { mergeNotes } from './notes.js';
import { mergeEpRatings } from './epRatings.js';
import { mergeOldViews } from './oldViews.js';
import { runWipe, wipeDecision, isValidWipe, readMeta, writeMeta } from './wipeLogic.js';
import { mergeWatched } from './watchedMerge.js';
import { createBaseTracker, mergeWatchedOnPull, sameValue, untickedSince } from './liveShowMerge.js';
import { showPatch } from './showPatch.js';

// --- sync engine state ---
let uid = null;
let unsubShows = null;
let flushTimer = null;
let applyingRemote = false;
let wiping = false; // true while wipeEverywhere() runs: pauses the normal flush
const sendWhole = new Set(); // show ids whose last upload failed: the retry writes the whole show
// The copy of each show the cloud was last known to hold (downloaded or uploaded). The live listener
// compares it with this device's copy to find ticks made here and not uploaded yet, and keeps them
// (liveShowMerge.js). In memory only: the sign-in pull rebuilds it.
const showBases = createBaseTracker();
// Device-only list of the episode keys the cloud held for each show at the last sync, so the next
// sign-in pull can tell "un-ticked on the other device" from "never uploaded" (liveShowMerge.js).
// Never uploaded, not in backups. Tagged with the account; ignored if it is missing or not this account's.
const SYNCED_KEY = 'watchnext-synced-v1';
let syncedKeys = {};
function loadSynced(forUid) {
  try {
    const o = JSON.parse(localStorage.getItem(SYNCED_KEY) || 'null');
    return o && o.uid === forUid && o.shows && typeof o.shows === 'object' ? o.shows : {};
  } catch (e) { return {}; }
}
let lastSyncedSave = 0;
function saveSynced(force) {
  if (!uid) return;
  const now = Date.now();
  if (!force && now - lastSyncedSave < 10000) return;
  lastSyncedSave = now;
  try { localStorage.setItem(SYNCED_KEY, JSON.stringify({ uid, shows: showBases.watchedKeys() })); } catch (e) { /* storage full: best effort */ }
}
function forgetSynced() {
  syncedKeys = {};
  unticks = {};
  try { localStorage.removeItem(SYNCED_KEY); localStorage.removeItem(UNTICK_KEY); } catch (e) { /* ignore */ }
}
// Device-only list of episodes un-ticked HERE and not uploaded yet: { showId: { key: episode as it
// was } }, per account. Saved before each upload, a show's entries dropped once its upload lands. The
// sign-in pull won't bring those episodes back after a restart (handover section 12, limit 1).
// Never uploaded, not in backups; signing out keeps it, another account never reads it.
const UNTICK_KEY = 'watchnext-unticks-v1';
let unticks = {};
function readUntickStore() {
  try {
    const o = JSON.parse(localStorage.getItem(UNTICK_KEY) || 'null');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch (e) { return {}; }
}
function loadUnticks(forUid) {
  const m = readUntickStore()[forUid];
  return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
}
function saveUnticks() {
  if (!uid) return;
  const o = readUntickStore();
  if (Object.keys(unticks).length) o[uid] = unticks; else delete o[uid];
  try {
    if (Object.keys(o).length) localStorage.setItem(UNTICK_KEY, JSON.stringify(o));
    else localStorage.removeItem(UNTICK_KEY);
  } catch (e) { /* storage full: best effort */ }
}

// --- per-account sync record (localStorage) -------------------------------
// lastSync = the last time this device finished a pull or a successful push;
// seenWipeId = the last wipe marker this device has handled. wipeLogic.js uses
// them to decide whether a wipe from another device applies here. lastSync is
// only advanced AFTER the first pull of a session (pulledOnce), because the pull
// is where a wipe marker is checked.
const META_KEY = 'watchnext-sync-v1';
let pulledOnce = false;
// The sign-in pull, wrapped: while it runs (or after it failed) nothing is uploaded, and flush()
// tries it again at most every PULL_RETRY_MS. See flush().
const PULL_RETRY_MS = 30000;
let pulling = false;
let pullFailedAt = 0;
function pull(forUid) {
  pulling = true;
  return pullAndMerge(forUid)
    .catch((err) => { pullFailedAt = Date.now(); console.error('Cloud pull failed:', err); })
    .finally(() => { pulling = false; });
}
function syncMeta(forUid) {
  try { return readMeta(localStorage.getItem(META_KEY), forUid); } catch (e) { return {}; }
}
function patchSyncMeta(forUid, patch) {
  try { localStorage.setItem(META_KEY, writeMeta(syncMeta(forUid), forUid, patch)); } catch (e) { /* storage full: best effort */ }
}
function touchSync(forUid) {
  if (pulledOnce && forUid) patchSyncMeta(forUid, { lastSync: new Date().toISOString() });
}
// Returns wipeDecision's verdict after acting on it.
function handleWipeDoc(forUid, data) {
  const meta = syncMeta(forUid);
  const verdict = wipeDecision(data, meta);
  if (verdict === 'apply') {
    wipeLibrary(); // clear shows + movies here, keep this device's settings, drop queued uploads
    forgetSynced();
    patchSyncMeta(forUid, { seenWipeId: data.id, seenWipeAt: data.at, lastSync: new Date().toISOString() });
  } else if (verdict === 'record') {
    patchSyncMeta(forUid, { seenWipeId: data.id, seenWipeAt: data.at });
  } else if (meta.seenWipeId === data.id && !meta.seenWipeAt && isValidWipe(data)) {
    patchSyncMeta(forUid, { seenWipeAt: data.at }); // handled before this field existed
  }
  return verdict;
}
let unsubWipe = null;
let unsubGoals = null;
let unsubHidden = null;
let unsubLists = null;
let unsubPeople = null;
let unsubSeen = null;

// Show docs uploaded by a device that has seen a wipe carry `_wipeAt` (that wipe's
// time). It only exists in the cloud: strip it before the doc enters local state or
// a backup file. Returns [cleanDoc, wipeAtOrUndefined].
function splitCloudShow(data) {
  const { _wipeAt, ...rest } = data || {};
  return [rest, typeof _wipeAt === 'string' ? _wipeAt : undefined];
}
const goalsRef = (forUid) => doc(db, 'users', forUid, 'library', 'goals');
// Discover's "Not interested" list: one doc, merged like goals (newest change per title wins).
const hiddenRef = (forUid) => doc(db, 'users', forUid, 'library', 'hidden');
const listsRef = (forUid) => doc(db, 'users', forUid, 'library', 'lists'); // your own lists, all in one doc
const peopleRef = (forUid) => doc(db, 'users', forUid, 'library', 'people'); // people you follow
// Discover's hit-rate log (titles it put on screen): one doc, a union across devices.
const seenRef = (forUid) => doc(db, 'users', forUid, 'library', 'discover');

// Flush is normally on a 2.5s timer, but that timer is throttled or paused
// while the tab is in the background — so a change made right before switching
// away (or reloading) could be lost. These fire a flush the moment the tab is
// hidden or the page is being unloaded, which matters most for deletes: an
// un-flushed delete leaves the Firestore doc in place, and the next sign-in
// pulls the "deleted" show straight back.
function flushOnLeave() {
  if (document.visibilityState === 'hidden') flush();
}

// Called by cloud.js's thin facade once this chunk has loaded. setUser is
// cloud.js's internal pub/sub setter, kept there (not here) so the reactive
// user state works even before this chunk arrives.
let reportSyncing = () => {};
let reportSwitch = () => {};
export function initCloudSyncEngine(setUser, setSyncing, setAccountSwitch) {
  if (!hasFirebaseConfig) return () => {};
  reportSyncing = typeof setSyncing === 'function' ? setSyncing : () => {};
  reportSwitch = typeof setAccountSwitch === 'function' ? setAccountSwitch : () => {};
  return onAuthStateChanged(auth, (user) => {
    setUser(user);
    if (user) beginAccount(user);
    else { endPendingSwitch(); stopSync(); }
  });
}

// --- account switch (see accountSwitch.js) ---------------------------------
// A different Google account signed in on a device that holds another account's library.
// Nothing syncs until the person picks Start fresh / Add this device's library / Cancel.
let pendingUser = null;
function readLocal(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function beginAccount(user) {
  const owner = readOwner(readLocal(OWNER_KEY), readLocal(META_KEY));
  const counts = libraryCounts(getState());
  const verdict = switchDecision(owner, user, counts);
  if (verdict === 'ask') {
    if (uid) stopSync(); // never keep syncing the previous account behind the prompt
    pendingUser = user;
    reportSwitch({ fromEmail: owner.email, toEmail: cleanEmail(user.email) || '', ...counts });
    return;
  }
  // An empty device changing hands still carries the old account's delete records: drop them.
  if (owner && owner.uid !== user.uid) clearAllTombstones();
  goOnline(user);
}
function goOnline(user) {
  endPendingSwitch();
  try { localStorage.setItem(OWNER_KEY, ownerRecord(user)); } catch (e) { /* storage full: best effort */ }
  startSync(user.uid);
  recordAccountEmail(user.uid, user.email);
}
function endPendingSwitch() {
  if (pendingUser) { pendingUser = null; reportSwitch(null); }
}

// The person's answer to the prompt: 'fresh' | 'merge' | 'cancel'. Returns false if no
// prompt was waiting (e.g. a double tap). The UI downloads a backup before calling 'fresh'.
export async function resolveAccountSwitch(choice) {
  const user = pendingUser;
  if (!user) return false;
  if (choice === 'cancel') {
    endPendingSwitch();
    await signOut(auth);
    return true;
  }
  if (choice !== 'fresh' && choice !== 'merge') return false;
  if (choice === 'fresh') { wipeLibrary(); forgetSynced(); } // shows, movies, goals, Not interested; keeps this device's settings
  clearAllTombstones(); // the old account's deletes must not delete anything in this one
  goOnline(user);
  return true;
}

// Write the account's email onto its own user document (users/{uid}) so the Firebase console
// shows whose data it is. The email only: never the name or photo. Best effort and written at
// most once per account per page load; { merge: true } leaves any other field on the doc alone.
let emailWritten = '';
export async function recordAccountEmail(forUid, rawEmail) {
  const email = cleanEmail(rawEmail);
  if (!forUid || !email || emailWritten === `${forUid}|${email}`) return false;
  try {
    await setDoc(doc(db, 'users', forUid), { email }, { merge: true });
    emailWritten = `${forUid}|${email}`;
    return true;
  } catch (err) {
    console.error('Could not record the account email:', err);
    return false;
  }
}

export function signIn() {
  return signInWithPopup(auth, googleProvider);
}

export function signOutCloud() {
  return signOut(auth);
}

function startSync(newUid) {
  uid = newUid;
  pulledOnce = false;
  showBases.clear();
  sendWhole.clear();
  syncedKeys = loadSynced(newUid); // from the last session: used by the pull below
  unticks = loadUnticks(newUid);
  reportSyncing(true); // the first download of this account's library has started
  // The pull checks for a wipe marker BEFORE merging. Only after it has finished
  // do we start listening for markers written later, so the two never race.
  pullFailedAt = 0;
  pull(uid)
    .then(() => {
      if (uid === newUid) reportSyncing(false); // downloaded (or failed): stop saying "syncing"
      if (uid !== newUid || unsubWipe) return;
      unsubWipe = onSnapshot(doc(db, 'users', newUid, 'library', 'wipe'), (snap) => {
        if (snap.exists()) handleWipeDoc(newUid, snap.data());
      });
      // Yearly goals changed on another device. Check for a wipe first, so a goals update that
      // races a "Delete everywhere" can't push this device's old goals back up.
      unsubGoals = onSnapshot(goalsRef(newUid), async (snap) => {
        if (snap.metadata.hasPendingWrites) return; // our own write, not news
        try {
          const w = await getDoc(doc(db, 'users', newUid, 'library', 'wipe'));
          if (w.exists()) handleWipeDoc(newUid, w.data());
        } catch (e) { /* offline: the cached answer is still good enough */ }
        if (uid !== newUid) return;
        if (applyRemoteGoals(snap.exists() ? snap.data().goals : {})) flush();
      });
      // "Not interested" changed on another device: same wipe-first rule as goals.
      unsubHidden = onSnapshot(hiddenRef(newUid), async (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        try {
          const w = await getDoc(doc(db, 'users', newUid, 'library', 'wipe'));
          if (w.exists()) handleWipeDoc(newUid, w.data());
        } catch (e) { /* offline: the cached answer is still good enough */ }
        if (uid !== newUid) return;
        if (applyRemoteHidden(snap.exists() ? snap.data().hidden : {})) flush();
      });
      // Your lists changed on another device: same wipe-first rule.
      unsubLists = onSnapshot(listsRef(newUid), async (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        try {
          const w = await getDoc(doc(db, 'users', newUid, 'library', 'wipe'));
          if (w.exists()) handleWipeDoc(newUid, w.data());
        } catch (e) { /* offline: the cached answer is still good enough */ }
        if (uid !== newUid) return;
        if (applyRemoteLists(snap.exists() ? snap.data().lists : {})) flush();
      });
      // Follows changed on another device: same wipe-first rule.
      unsubPeople = onSnapshot(peopleRef(newUid), async (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        try {
          const w = await getDoc(doc(db, 'users', newUid, 'library', 'wipe'));
          if (w.exists()) handleWipeDoc(newUid, w.data());
        } catch (e) { /* offline: the cached answer is still good enough */ }
        if (uid !== newUid) return;
        if (applyRemotePeople(snap.exists() ? snap.data().people : {})) flush();
      });
      // Discover's hit log grew on another device: same wipe-first rule.
      unsubSeen = onSnapshot(seenRef(newUid), async (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        try {
          const w = await getDoc(doc(db, 'users', newUid, 'library', 'wipe'));
          if (w.exists()) handleWipeDoc(newUid, w.data());
        } catch (e) { /* offline: the cached answer is still good enough */ }
        if (uid !== newUid) return;
        if (applyRemoteSeen(snap.exists() ? snap.data().log : {})) flush();
      });
      // Live changes to shows (the other device). Started only AFTER the pull has merged, so the
      // first snapshot (every show arrives as "added") can't overwrite ticks made since the last sync.
      unsubShows = onSnapshot(collection(db, 'users', newUid, 'shows'), (snap) => {
        applyingRemote = true;
        try {
          update((s) => {
            snap.docChanges().forEach((change) => {
              const id = change.doc.id;
              if (change.type === 'removed') {
                delete s.shows[id];
                showBases.forget(id);
                return;
              }
              // A remote add/update for a show we've deleted locally must not
              // resurrect it — drop it and re-queue the Firestore delete.
              const [remote, wipeAt] = splitCloudShow(change.doc.data());
              if (isTombstoned(id, wipeAt)) {
                delete s.shows[id];
                showBases.forget(id);
                queueShowDelete(id);
                return;
              }
              clearTombstone(id); // accepted: a deliberate restore/add after a wipe lifts that wipe's tombstone
              // Not a plain overwrite: ticks and edits made here that are not uploaded yet are kept.
              s.shows[id] = showBases.apply(id, s.shows[id], remote);
            });
          });
        } finally {
          applyingRemote = false;
        }
      });
    });

  clearInterval(flushTimer);
  flushTimer = setInterval(flush, 2500);

  document.addEventListener('visibilitychange', flushOnLeave);
  window.addEventListener('pagehide', flush);
}

function stopSync() {
  if (unsubShows) unsubShows();
  unsubShows = null;
  if (unsubWipe) unsubWipe();
  unsubWipe = null;
  if (unsubGoals) unsubGoals();
  unsubGoals = null;
  if (unsubHidden) unsubHidden();
  unsubHidden = null;
  if (unsubLists) unsubLists();
  unsubLists = null;
  if (unsubPeople) unsubPeople();
  unsubPeople = null;
  if (unsubSeen) unsubSeen();
  unsubSeen = null;
  if (pulledOnce) saveSynced(true); // never save before the pull: the list would be empty
  pulledOnce = false;
  uid = null;
  showBases.clear();
  sendWhole.clear();
  reportSyncing(false);
  clearInterval(flushTimer);
  flushTimer = null;
  document.removeEventListener('visibilitychange', flushOnLeave);
  window.removeEventListener('pagehide', flush);
}

async function pullAndMerge(forUid) {
  // A wipe-everywhere from another device? Check BEFORE reading shows/movies: the
  // wipe is committed atomically, so if the marker is visible, the shows and movies
  // read next are already the post-wipe ones and nothing stale can be merged back.
  const wipeSnap = await getDoc(doc(db, 'users', forUid, 'library', 'wipe'));
  if (wipeSnap.exists()) handleWipeDoc(forUid, wipeSnap.data());

  const [showsSnap, moviesSnap, goalsSnap, hiddenSnap, seenSnap, listsSnap, peopleSnap] = await Promise.all([
    getDocs(collection(db, 'users', forUid, 'shows')),
    getDoc(doc(db, 'users', forUid, 'library', 'movies')),
    getDoc(goalsRef(forUid)),
    getDoc(hiddenRef(forUid)),
    getDoc(seenRef(forUid)),
    getDoc(listsRef(forUid)),
    getDoc(peopleRef(forUid)),
  ]);

  const cloudShows = new Map(); // id -> [cloud copy, its _wipeAt]: after the merge, only shows that differ go up
  update((s) => {
    showsSnap.forEach((d) => {
      // Skip shows the user deleted for good: don't merge them back in, and
      // re-queue the Firestore delete so the remote doc gets cleaned up.
      const [remote, wipeAt] = splitCloudShow(d.data());
      if (isTombstoned(d.id, wipeAt)) {
        queueShowDelete(d.id);
        showBases.forget(d.id);
        return;
      }
      clearTombstone(d.id);
      cloudShows.set(d.id, [remote, wipeAt]);
      showBases.remember(d.id, showBases.snap(remote)); // what the cloud holds now: the baseline for the live listener
      const local = s.shows[d.id];
      if (!local) {
        s.shows[d.id] = remote;
        return;
      }
      // Union watched maps so an episode marked on either device stays marked.
      const watched = mergeWatchedOnPull(remote.watched, local.watched, syncedKeys[d.id], unticks[d.id]);
      if (unticks[d.id]) {
        // keep only un-ticks the cloud still has to hear about (they go up with the upload below)
        const left = Object.fromEntries(Object.entries(unticks[d.id]).filter(([k]) => !(k in watched) && remote.watched && k in remote.watched));
        if (Object.keys(left).length) unticks[d.id] = left; else delete unticks[d.id];
      }
      const merged = { ...remote, ...local, watched };
      // Episode notes are a union too, so a note written on another device isn't
      // lost when this device already has some of its own (yours win per episode).
      const notes = mergeNotes(local.notes, remote.notes);
      if (notes) merged.notes = notes;
      else delete merged.notes;
      // Episode ratings: a union too; an episode rated on both devices keeps the newer rating.
      const epRatings = mergeEpRatings(local.epRatings, remote.epRatings);
      if (epRatings) merged.epRatings = epRatings;
      else delete merged.epRatings;
      // Dates of past rewatches / "+1"s: a union too, so neither device loses the other's.
      const oldViews = mergeOldViews(local.oldViews, remote.oldViews);
      if (oldViews) merged.oldViews = oldViews;
      else delete merged.oldViews;
      s.shows[d.id] = merged;
    });

    if (moviesSnap.exists()) {
      // Union the two lists, but never bring back a viewing either side has removed (or moved
      // to another date): see movieTombsLogic.js.
      const data = moviesSnap.data();
      const m = mergeRemoteMovies(s.movies, data.movies || [], getMovieTombs(), data.removed);
      s.movies = m.movies;
      setMovieTombs(m.tombs);
    }
  });

  // Yearly goals: the most recently changed copy of each year wins (and this device's newer
  // ones are queued to go up).
  applyRemoteGoals(goalsSnap.exists() ? goalsSnap.data().goals : {});
  applyRemoteHidden(hiddenSnap.exists() ? hiddenSnap.data().hidden : {});
  applyRemoteLists(listsSnap.exists() ? listsSnap.data().lists : {});
  applyRemotePeople(peopleSnap.exists() ? peopleSnap.data().people : {});
  applyRemoteSeen(seenSnap.exists() ? seenSnap.data().log : {});

  syncedKeys = {};
  saveSynced(true); // what the cloud holds now, kept for the next app start
  saveUnticks();
  // Push the merged result back up once, so both sides converge: only shows the cloud lacks, holds
  // differently, or holds without this device's wipe stamp (it used to be all ~260 at every start).
  const seenWipeAt = syncMeta(forUid).seenWipeAt;
  Object.entries(getState().shows).forEach(([id, show]) => {
    const c = cloudShows.get(id);
    if (!c || !sameValue(show, c[0]) || (seenWipeAt && c[1] !== seenWipeAt)) markShowDirty(id);
  });
  markMoviesDirty();
  pulledOnce = true;
  touchSync(forUid);
  flush();
}

async function flush() {
  if (!uid || applyingRemote || wiping) return;
  // Uploading before the sign-in pull has merged would write this device's copy over newer cloud
  // ticks (handover section 12, limit 3). Changes stay queued; the pull marks every show to go up.
  if (!pulledOnce) {
    if (!pulling && Date.now() - pullFailedAt >= PULL_RETRY_MS) pull(uid);
    return;
  }
  const { showIds, movies, goals, hidden, lists, people, seen, deletedIds } = takeDirty();
  const hasDeletes = deletedIds && deletedIds.size > 0;
  if (showIds.size === 0 && !movies && !goals && !hidden && !lists && !people && !seen && !hasDeletes) return;

  const state = getState();
  const seenWipeAt = syncMeta(uid).seenWipeAt; // lets the device that ran a wipe tell a restore from a stale push
  const batch = writeBatch(db);
  const sent = new Map(); // a copy of each show as uploaded: it becomes the baseline once the upload lands
  showIds.forEach((id) => {
    if (hasDeletes && deletedIds.has(id)) return; // a delete wins over an update
    const show = state.shows[id];
    if (!show) return;
    const gone = untickedSince(showBases.get(id), show);
    if (Object.keys(gone).length) unticks[id] = { ...unticks[id], ...gone };
    const ref = doc(db, 'users', uid, 'shows', id);
    // Only what changed since the cloud copy, so two devices ticking the same show don't overwrite
    // each other (showPatch.js). Whole show when the cloud copy is unknown or the last try failed.
    const patch = sendWhole.has(id) ? null : showPatch(showBases.get(id), show, deleteField());
    if (patch) {
      if (seenWipeAt) patch._wipeAt = seenWipeAt;
      if (Object.keys(patch).length === 0) return; // changed and changed back: nothing to send
      batch.update(ref, patch);
    } else {
      batch.set(ref, seenWipeAt ? { ...show, _wipeAt: seenWipeAt } : show);
    }
    sent.set(id, showBases.snap(show));
  });
  saveUnticks(); // before the upload: if it never lands (offline, app closed), the next start still knows
  if (hasDeletes) {
    deletedIds.forEach((id) => {
      batch.delete(doc(db, 'users', uid, 'shows', id));
    });
  }
  if (movies) {
    batch.set(doc(db, 'users', uid, 'library', 'movies'), { movies: state.movies, removed: getMovieTombs() });
  }
  if (goals) {
    batch.set(goalsRef(uid), { goals: sanitizeGoals(state.goals) });
  }
  if (lists) {
    batch.set(listsRef(uid), { lists: sanitizeLists(state.lists) });
  }
  if (people) {
    batch.set(peopleRef(uid), { people: sanitizePeople(state.people) });
  }
  if (hidden) {
    batch.set(hiddenRef(uid), { hidden: sanitizeHidden(state.hidden) });
  }
  if (seen) {
    batch.set(seenRef(uid), { log: sanitizeLog(state.seenLog) });
  }

  try {
    await batch.commit();
    sent.forEach((snapshot, id) => { showBases.remember(id, snapshot); sendWhole.delete(id); delete unticks[id]; });
    saveUnticks();
    saveSynced(document.visibilityState === 'hidden');
    touchSync(uid);
  } catch (err) {
    console.error('Cloud sync failed, will retry on next change:', err);
    // put everything back so the next flush retries it; shows go up whole then (an update fails
    // for good if the document is gone, and would keep failing the whole batch)
    showIds.forEach((id) => { markShowDirty(id); sendWhole.add(id); });
    if (hasDeletes) deletedIds.forEach(queueShowDelete);
    if (movies) markMoviesDirty();
    if (goals) markGoalsDirty();
    if (hidden) markHiddenDirty();
    if (lists) markListsDirty();
    if (people) markPeopleDirty();
    if (seen) markSeenDirty();
  }
}

// ---------------------------------------------------------------------------
// "Delete everywhere": wipe the whole account, not just this device. The flow
// (and why it works) lives in wipeLogic.js; this just connects it to Firestore.
// Needs no rules change: firestore.rules already allows users/{uid}/**.
// ---------------------------------------------------------------------------
const newId = () =>
  (globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

export async function wipeEverywhere() {
  if (!uid) throw new Error('You are not signed in');
  const forUid = uid;
  const showDoc = (id) => doc(db, 'users', forUid, 'shows', id);
  wiping = true;
  try {
    return await runWipe({
      listRemoteIds: async () => (await getDocs(collection(db, 'users', forUid, 'shows'))).docs.map((d) => d.id),
      localIds: () => Object.keys(getState().shows),
      markSeen: (id) => patchSyncMeta(forUid, { seenWipeId: id }),
      commitDeletes: async (ids) => {
        const b = writeBatch(db);
        ids.forEach((id) => b.delete(showDoc(id)));
        await b.commit();
      },
      commitFinal: async (ids, marker) => {
        const b = writeBatch(db);
        ids.forEach((id) => b.delete(showDoc(id)));
        b.set(doc(db, 'users', forUid, 'library', 'movies'), { movies: [] });
        b.set(goalsRef(forUid), { goals: {} });
        b.set(hiddenRef(forUid), { hidden: {} });
        b.set(listsRef(forUid), { lists: {} });
        b.set(peopleRef(forUid), { people: {} });
        b.set(seenRef(forUid), { log: {} });
        b.set(doc(db, 'users', forUid, 'library', 'wipe'), marker);
        await b.commit();
      },
      clearLocal: (ids, marker) => {
        resetAll(); // same as "Delete all data": shows, movies, settings (TMDB key) on this device
        takeDirty(); // nothing queued may be pushed back up
        showBases.clear();
        sendWhole.clear();
        forgetSynced();
        // So a STALE device pushing these back can't resurrect them here. Tagged with the wipe's
        // time: a device that has seen this wipe stamps its uploads with it, so its deliberate
        // restore from backup is let through instead of being deleted again.
        addWipeTombstones(ids, marker.at);
        patchSyncMeta(forUid, { seenWipeAt: marker.at, lastSync: new Date().toISOString() });
      },
      now: () => new Date().toISOString(),
      randomId: newId,
    });
  } finally {
    wiping = false;
  }
}
