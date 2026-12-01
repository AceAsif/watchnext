// PURE: when each viewing of an episode happened. One rule for every Stats card
// (Year in review, Goals, Month in review, This month vs last year), so they always agree.
//
// An episode record is { at, n, last?, … }: `at` = the FIRST watch, `n` = times watched,
// `last` = the latest "+1". Rewatch mode keeps its own date per episode in
// show.rewatch.done["1x1"]. Each viewing counts on its own date where we know it:
//   the first watch on `at`, a rewatch-mode tick on its done date, a "+1" on `last`.
// Extra viewings with no date of their own (old imports) count on the first date.
// Dates of PAST rewatches and earlier "+1"s are kept in show.oldViews (store/oldViews.js), so they
// stay in the year they happened after a round ends or a newer "+1" replaces `last`.
// Rewatch rounds that ended before oldViews existed left only a count and an end date; their
// episodes are not known, so up to that many undated viewings are counted on the round's end date.
// So "Bring back first watch dates" moves only the FIRST viewing back in time; a rewatch
// you did this month stays in this month.

const count = (n) => { const v = Math.floor(Number(n)); return Number.isFinite(v) && v >= 1 ? v : 1; };
const isIso = (v) => typeof v === 'string' && v.length >= 10 && Number.isFinite(Date.parse(v));

/**
 * w: the episode record; doneAt: the extra dated viewings of this episode from doneDates(show)[key]
 * (a list of ISO dates; one ISO string or nothing also works).
 * Returns [{ at, own }] — one entry per viewing (length = n). own=false marks an extra
 * viewing that had no date of its own and was put on the first date.
 */
export function viewingDates(w, doneAt) {
  if (!w || typeof w !== 'object' || !isIso(w.at)) return [];
  const out = [{ at: w.at, own: true }];
  let extra = count(w.n) - 1;
  for (const d of Array.isArray(doneAt) ? doneAt : [doneAt]) {
    if (extra > 0 && isIso(d)) { out.push({ at: d, own: true }); extra--; }
  }
  if (extra > 0 && isIso(w.last)) { out.push({ at: w.last, own: true }); extra--; }
  for (; extra > 0; extra--) out.push({ at: w.at, own: false });
  return out;
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// Every extra dated viewing of a show's episodes, except each episode's latest "+1" (that one is
// `last`): { "1x1": [ISO, …] }. Past rounds and older "+1"s (show.oldViews), the round that is on now
// (show.rewatch.done), and, for rounds that ended before oldViews existed, an estimate (see top).
export function doneDates(show) {
  const out = {};
  if (!isObj(show)) return out;
  const add = (k, d) => { if (isIso(d)) (out[k] || (out[k] = [])).push(d); };
  if (isObj(show.oldViews)) for (const [k, list] of Object.entries(show.oldViews)) for (const d of Array.isArray(list) ? list : []) add(k, d);
  if (isObj(show.rewatch) && isObj(show.rewatch.done)) for (const [k, d] of Object.entries(show.rewatch.done)) add(k, d);

  // Old finished rounds with no dates saved: put up to `eps` of the still-undated viewings on the round's end date.
  const legacy = (Array.isArray(show.rewatchLog) ? show.rewatchLog : [])
    .filter((r) => isObj(r) && !r.arch && isIso(r.finished) && Number.isInteger(r.eps) && r.eps > 0);
  if (legacy.length && isObj(show.watched)) {
    const spare = {};
    for (const [k, w] of Object.entries(show.watched)) {
      if (!isObj(w)) continue;
      const dated = (out[k] ? out[k].length : 0) + (isIso(w.last) ? 1 : 0);
      const room = count(w.n) - 1 - dated;
      if (room > 0) spare[k] = room;
    }
    const keys = Object.keys(spare).sort();
    for (const r of legacy.slice().sort((a, b) => Date.parse(a.finished) - Date.parse(b.finished))) {
      let budget = r.eps;
      for (const k of keys) {
        if (budget <= 0) break;
        if (spare[k] > 0) { add(k, r.finished); spare[k]--; budget--; }
      }
    }
  }
  return out;
}
