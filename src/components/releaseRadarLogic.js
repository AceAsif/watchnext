// PURE (storage passed in): "Release radar" on the Watchlist: when the films on your watchlist come
// out digitally (to rent, buy or stream at home). TMDB's /movie/{id}/release_dates lists release
// dates per country; type 4 is "Digital". Your region first, else the US date (marked "US").
// Looked up only when you tap "Check", at most once a week per film; saved on this device only.

export const RADAR_KEY = 'watchnext-release-radar-v1';
export const RADAR_FRESH_DAYS = 7;
export const RADAR_PAST_DAYS = 14; // also list films that came out in the last two weeks
const DAY = 86400000;
const ISO = /^\d{4}-\d{2}-\d{2}/;

/** TMDB release_dates answer -> { day: 'YYYY-MM-DD', region } or null. */
export function digitalDate(json, region = 'AU') {
  const list = (json && Array.isArray(json.results)) ? json.results : [];
  const pick = (cc) => {
    const r = list.find((x) => x && x.iso_3166_1 === cc);
    const days = ((r && r.release_dates) || []).filter((d) => d && d.type === 4 && ISO.test(d.release_date || '')).map((d) => d.release_date.slice(0, 10)).sort();
    return days.length ? { day: days[0], region: cc } : null;
  };
  return pick(region) || (region !== 'US' ? pick('US') : null);
}

export function loadRadar(storage) {
  try { const j = JSON.parse(storage.getItem(RADAR_KEY) || '{}'); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; }
}
export function saveRadar(storage, cache) { try { storage.setItem(RADAR_KEY, JSON.stringify(cache)); } catch { /* full: looked up again next time */ } }

/** Planned films (with a TMDB id) that need a look-up: never checked, another region, or older than a week. */
export function needsCheck(movies, cache, region, now = Date.now()) {
  return (movies || []).filter((m) => m && m.status === 'planned' && m.tmdbId != null).filter((m) => {
    const e = cache[m.tmdbId];
    return !e || e.region !== region || !(now - Date.parse(e.at) < RADAR_FRESH_DAYS * DAY);
  });
}

/** Rows to show: planned films with a digital date from RADAR_PAST_DAYS ago onwards, soonest first. */
export function radarRows(movies, cache, today) {
  const from = new Date(Date.parse(today) - RADAR_PAST_DAYS * DAY).toISOString().slice(0, 10);
  const rows = [];
  const seen = new Set();
  for (const m of movies || []) {
    if (!m || m.status !== 'planned' || m.tmdbId == null || seen.has(m.tmdbId)) continue;
    const e = cache[m.tmdbId];
    if (!e || !e.digital || e.digital.day < from) continue;
    seen.add(m.tmdbId);
    rows.push({ tmdbId: m.tmdbId, name: m.name, poster: m.poster || null, day: e.digital.day, region: e.digital.region, out: e.digital.day <= today });
  }
  return rows.sort((a, b) => a.day.localeCompare(b.day) || String(a.name).localeCompare(String(b.name)));
}
