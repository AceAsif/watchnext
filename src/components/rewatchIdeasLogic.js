// PURE: "Worth a rewatch" on Up Next: shows you loved (4.5★+ or ♥) that you finished or
// stopped at least REWATCH_YEARS ago, longest ago first. Dropped shows and shows you are
// rewatching now are left out.
import { localDate } from './csvExport.js';

export const REWATCH_YEARS = 3;
export const REWATCH_MAX = 3;

const dayNum = (ds) => { const [y, m, d] = ds.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };

/** shows: state.shows; today: 'YYYY-MM-DD'; lastWatchDate(show) -> ISO. Returns [{ id, show, years }]. */
export function rewatchIdeas(shows, today, lastWatchDate, years = REWATCH_YEARS, max = REWATCH_MAX) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today || '')) return [];
  const out = [];
  for (const [id, s] of Object.entries(shows || {})) {
    if (!s || typeof s !== 'object' || s.dropped || (s.rewatch && s.rewatch.started)) continue;
    if (!(Number(s.rating) >= 4.5 || s.favourite)) continue;
    const last = localDate(lastWatchDate(s) || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(last)) continue;
    const ago = Math.floor((dayNum(today) - dayNum(last)) / 365.25);
    if (ago >= years) out.push({ id, show: s, years: ago });
  }
  return out.sort((a, b) => b.years - a.years || String(a.show.name).localeCompare(String(b.show.name))).slice(0, max);
}
