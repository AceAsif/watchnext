// PURE: finds shows saved twice (Settings → "Duplicate shows"). No DOM, no store.
// Two records are the same show when they have the same TMDB id, or the same name (case and
// spacing ignored) and no different TMDB ids. This only LISTS them; you delete the extra copy.
import { normTitle } from './duplicateMoviesLogic.js';

/** shows: state.shows; seen(show) -> watched episodes. Returns [[ [id, show, seen], ... ], ...], most watched copy first. */
export function findDuplicateShows(shows, seen) {
  const groups = [];
  const byId = new Map();
  const byName = new Map();
  for (const [id, s] of Object.entries(shows || {})) {
    if (!s || typeof s !== 'object') continue;
    const row = [id, s, seen(s)];
    const tid = s.tmdbId ? String(s.tmdbId) : '';
    const name = normTitle(s.name);
    let g = (tid && byId.get(tid)) || (name && byName.get(name));
    // same name but a different TMDB id: a remake or another country's version, not a copy
    if (g && tid && g.some(([, o]) => o.tmdbId && String(o.tmdbId) !== tid)) g = null;
    if (!g) { g = []; groups.push(g); }
    g.push(row);
    if (tid && !byId.has(tid)) byId.set(tid, g);
    if (name && !byName.has(name)) byName.set(name, g);
  }
  return groups
    .filter((g) => g.length > 1)
    .map((g) => g.sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0])))
    .sort((a, b) => String(a[0][1].name).localeCompare(String(b[0][1].name)));
}
