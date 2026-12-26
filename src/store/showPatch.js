// PURE: what to upload for a show, instead of the whole record (handover section 12, limit 2).
// No DOM, no Firestore, no store.
//
// Every upload used to write the WHOLE show document, so the last device to write won: two devices
// ticking the same show within one 2.5 s upload window could lose a tick. Now an upload sends only
// what changed since `base` (the copy the cloud was last known to hold):
//   - single episodes in watched / notes / epRatings, as field paths ('watched.9x8'), `del` for removed
//   - any other changed field as a whole ('rating', 'upcoming' ...), `del` if removed
// The stored data looks exactly the same as before.
//
// Returns null when a whole-show write is needed (no base, or a name Firestore can't take as a path).
// Returns {} when nothing changed.

import { sameValue } from './liveShowMerge.js';

const PER_EPISODE = new Set(['watched', 'notes', 'epRatings']);
const SAFE = /^[A-Za-z0-9_-]+$/; // a plain name is safe in a dotted Firestore field path
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export function showPatch(base, show, del) {
  if (!isObj(base) || !isObj(show)) return null;
  const out = {};
  for (const f of new Set([...Object.keys(base), ...Object.keys(show)])) {
    const a = base[f];
    const b = show[f];
    if (sameValue(a, b)) continue;
    if (!SAFE.test(f) || /^__.*__$/.test(f)) return null;
    if (b === undefined) { out[f] = del; continue; }
    const keys = isObj(a) && isObj(b) ? [...new Set([...Object.keys(a), ...Object.keys(b)])] : null;
    if (PER_EPISODE.has(f) && keys && keys.every((k) => SAFE.test(k))) {
      for (const k of keys) {
        if (!sameValue(a[k], b[k])) out[`${f}.${k}`] = b[k] === undefined ? del : b[k];
      }
    } else {
      out[f] = b;
    }
  }
  return out;
}
