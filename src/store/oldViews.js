// Dates of past extra viewings of an episode (rewatches and "+1"s). PURE: no store, no React,
// so Stats, the cloud-sync merge and backup restore share it and it can be tested in plain node.
//
// WHY. An episode record keeps only the FIRST watch (`at`), a count (`n`) and the LATEST "+1" (`last`);
// a rewatch round keeps its dates in show.rewatch.done only while the round is on. Once a round
// ended, or a second "+1" replaced `last`, those dates were lost and the viewings fell back to the
// first-watch date (maybe years ago), so the year's goals and stats lost them.
//
// DATA MODEL
//   show.oldViews = { "1x5": ["2026-10-12T09:00:00.000Z", …], … }   (dates oldest first)
//   - Written when a rewatch round ends (each ticked episode's date) and when a "+1" replaces an
//     older `last`. It sits on the show record, so it syncs and is backed up with the show.
//   - Never stored as `undefined` or as an empty map (Firestore rejects undefined): the last
//     date removed removes the whole property. Never mutates its input.
//   - Older app versions simply ignore the field.

import { isEpKey } from './notes.js';

export const VIEWS_MAX = 60; // per episode: far more than anyone rewatches
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isoOk = (s) => typeof s === 'string' && s.length >= 10 && Number.isFinite(Date.parse(s));

const cleanList = (list) => {
  const seen = new Set();
  const out = [];
  for (const d of Array.isArray(list) ? list : []) if (isoOk(d) && !seen.has(d)) { seen.add(d); out.push(d); }
  return out.sort().slice(-VIEWS_MAX);
};

// A stored map, cleaned (a file or the cloud isn't trusted). undefined when nothing is left.
export function cleanOldViews(raw) {
  if (!isObj(raw)) return undefined;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isEpKey(k)) continue;
    const list = cleanList(v);
    if (list.length) out[k] = list;
  }
  return Object.keys(out).length ? out : undefined;
}

// Union of two maps (this device's and the cloud's / a backup's). Per episode, every date is kept once.
export function mergeOldViews(a, b) {
  const x = cleanOldViews(a) || {};
  const y = cleanOldViews(b) || {};
  const out = {};
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) out[k] = cleanList([...(x[k] || []), ...(y[k] || [])]);
  return Object.keys(out).length ? out : undefined;
}

// The NEW map after remembering one more date for episode `key`.
export function addOldView(map, key, iso) {
  if (!isEpKey(key) || !isoOk(iso)) return cleanOldViews(map);
  return mergeOldViews(map, { [key]: [iso] });
}

// The NEW map after forgetting one date (Undo of a "+1").
export function removeOldView(map, key, iso) {
  const m = cleanOldViews(map);
  if (!m || !m[key]) return m;
  const list = m[key].filter((d) => d !== iso);
  const out = { ...m };
  if (list.length) out[key] = list; else delete out[key];
  return Object.keys(out).length ? out : undefined;
}

// A finished round's { "1x1": ISO } dates, added to the map.
export function archiveRound(map, done) {
  let out = cleanOldViews(map);
  for (const [k, d] of Object.entries(isObj(done) ? done : {})) out = addOldView(out, k, d);
  return out;
}
