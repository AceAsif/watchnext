// PURE: "Still watching?" on Up Next: shows in Continue watching that you have not touched for
// STALE_DAYS or more, longest-forgotten first. "Keep" hides a show for another STALE_DAYS; that
// choice is device-only (localStorage KEPT_KEY: { showId: 'YYYY-MM-DD' kept on }).
import { localDate } from './csvExport.js';

export const STALE_DAYS = 60;
export const STALE_MAX = 3;
export const KEPT_KEY = 'watchnext-stale-kept-v1';

const dayNum = (ds) => { const [y, m, d] = ds.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
const isDay = (ds) => /^\d{4}-\d{2}-\d{2}$/.test(ds || '');

/**
 * cont: Continue watching rows [{ id, show }]; today: 'YYYY-MM-DD' (local); lastWatchDate(show): ISO;
 * kept: { id: 'YYYY-MM-DD' }. Returns [{ id, show, days }] (days since the last watch).
 */
export function staleShows(cont, today, lastWatchDate, kept = {}, days = STALE_DAYS, max = STALE_MAX) {
  if (!isDay(today)) return [];
  const now = dayNum(today);
  const out = [];
  for (const c of Array.isArray(cont) ? cont : []) {
    if (!c || !c.show || c.rewatch) continue;
    const last = localDate(lastWatchDate(c.show) || '');
    if (!isDay(last)) continue;
    const ago = now - dayNum(last);
    const keptOn = kept && kept[c.id];
    if (ago < days || (isDay(keptOn) && now - dayNum(keptOn) < days)) continue;
    out.push({ id: c.id, show: c.show, days: ago });
  }
  return out.sort((a, b) => b.days - a.days || String(a.show.name).localeCompare(String(b.show.name))).slice(0, max);
}

export function readKept() {
  try { return JSON.parse(localStorage.getItem(KEPT_KEY) || '{}') || {}; } catch { return {}; }
}

export function keepShow(id, today) {
  const kept = readKept();
  // A Keep older than STALE_DAYS no longer hides anything: drop it so the list doesn't only grow.
  for (const [k, day] of Object.entries(kept)) if (!isDay(day) || dayNum(today) - dayNum(day) >= STALE_DAYS) delete kept[k];
  kept[id] = today;
  try { localStorage.setItem(KEPT_KEY, JSON.stringify(kept)); } catch { /* storage full or blocked: it shows again next time */ }
  return kept;
}
