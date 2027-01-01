// PURE: "On this day": what you watched on today's date (local day) in earlier years.
// Episodes count on their FIRST watch date (`at`), films on watchedAt. Bulk-import minutes
// (bulkMinutes: 15+ episodes stamped in one minute) are left out: those dates are import times,
// not viewing days. Feb 29 is only matched on Feb 29.
import { localDate } from './csvExport.js';
import { bulkMinutes } from './finishCardLogic.js';

const ep = (key) => {
  const [s, e] = String(key).split('x').map(Number);
  return Number.isInteger(s) && Number.isInteger(e) ? `S${String(s).padStart(2, '0')}·E${String(e).padStart(2, '0')}` : null;
};

/**
 * shows: state.shows, movies: state.movies, today: 'YYYY-MM-DD' (local).
 * Returns up to `max` rows, newest year first:
 *   { kind: 'tv', id, name, years, eps: ['S09·E07', …] } or { kind: 'movie', name, years }
 */
export function onThisDay(shows, movies, today, max = 4) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today || '')) return [];
  const year = Number(today.slice(0, 4));
  const md = today.slice(5);
  const bulk = bulkMinutes(shows);
  const rows = [];
  for (const [id, s] of Object.entries(shows || {})) {
    if (!s || typeof s !== 'object') continue;
    const byYear = {};
    for (const [key, w] of Object.entries(s.watched || {})) {
      if (!w || !w.at || bulk.has(String(w.at).slice(0, 16))) continue;
      const d = localDate(w.at);
      if (d.slice(5) !== md || Number(d.slice(0, 4)) >= year) continue;
      const label = ep(key);
      if (label) (byYear[d.slice(0, 4)] || (byYear[d.slice(0, 4)] = [])).push(label);
    }
    for (const [y, eps] of Object.entries(byYear)) rows.push({ kind: 'tv', id, name: s.name || 'A show', years: year - Number(y), eps: eps.sort() });
  }
  for (const m of Array.isArray(movies) ? movies : []) {
    if (!m || m.status !== 'watched' || !m.watchedAt) continue;
    const d = localDate(m.watchedAt);
    if (d.slice(5) === md && Number(d.slice(0, 4)) < year) rows.push({ kind: 'movie', name: m.name || 'A film', years: year - Number(d.slice(0, 4)) });
  }
  rows.sort((a, b) => a.years - b.years || (b.eps ? b.eps.length : 1) - (a.eps ? a.eps.length : 1));
  return rows.slice(0, max);
}

export const yearsAgo = (n) => (n === 1 ? '1 year ago' : `${n} years ago`);
