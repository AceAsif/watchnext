// PURE: "Anniversaries" on Up Next: today is N years since you started a favourite show (♥).
// "Started" = the local day of its earliest first-watch (`at`). A show with any episode in a bulk-import
// minute is skipped: its real start day is unknown (same rule as the finish card). Feb 29 only matches Feb 29.
import { localDate } from './csvExport.js';
import { bulkMinutes } from './finishCardLogic.js';

/** shows: state.shows, today 'YYYY-MM-DD'. Returns [{ id, name, years }], most years first. */
export function anniversaries(shows, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today || '')) return [];
  const bulk = bulkMinutes(shows);
  const out = [];
  for (const [id, s] of Object.entries(shows || {})) {
    if (!s || s.favourite !== true) continue;
    let first = '';
    const eps = Object.values(s.watched || {}).filter((w) => w && w.at);
    if (eps.some((w) => bulk.has(String(w.at).slice(0, 16)))) continue;
    for (const w of eps) {
      const d = localDate(w.at);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && (!first || d < first)) first = d;
    }
    if (!first || first.slice(5) !== today.slice(5)) continue;
    const years = Number(today.slice(0, 4)) - Number(first.slice(0, 4));
    if (years >= 1) out.push({ id, name: s.name || 'A show', years });
  }
  return out.sort((a, b) => b.years - a.years || a.name.localeCompare(b.name));
}

export const anniversaryLine = (a) => `${a.years} year${a.years === 1 ? '' : 's'} since you started ${a.name} ♥`;
