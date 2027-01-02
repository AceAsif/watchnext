// PURE (storage passed in): "Cost per hour" in Stats → Breakdown. You type what each service costs a
// month; it is divided by the hours you watched there in the last 30 days. "There" = the show's or
// film's "Where you watch" platform (show.platform / movie.platform). Minutes are counted like the
// rest of Stats: each viewing on its own day, an episode's w.min (else 40), a film's runtimeMin
// (else 110). Prices are saved on this device only.
import { viewingDates, doneDates } from './viewingDates.js';
import { localDate } from './csvExport.js';

export const PRICES_KEY = 'watchnext-service-prices-v1';
export const COST_DAYS = 30;

const dayMinus = (day, n) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10); };

/** Minutes per platform id in the COST_DAYS days up to today. */
export function recentPlatformMinutes(shows, movies, today, days = COST_DAYS) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today || '')) return {};
  const from = dayMinus(today, days - 1);
  const inRange = (iso) => { const d = localDate(iso || ''); return d >= from && d <= today; };
  const out = {};
  const add = (pid, min) => { if (pid) out[pid] = (out[pid] || 0) + min; };
  for (const s of Object.values(shows || {})) {
    if (!s || !s.platform) continue;
    const done = doneDates(s);
    for (const [k, w] of Object.entries(s.watched || {})) {
      if (!w) continue;
      for (const v of viewingDates(w, done[k])) if (inRange(v.at)) add(s.platform, w.min || 40);
    }
  }
  for (const m of Array.isArray(movies) ? movies : []) {
    if (m && (m.status || 'watched') === 'watched' && inRange(m.watchedAt)) add(m.platform, m.runtimeMin || 110);
  }
  return out;
}

export function readPrices(storage) {
  try {
    const j = JSON.parse(storage.getItem(PRICES_KEY) || '{}');
    return Object.fromEntries(Object.entries(j && typeof j === 'object' ? j : {}).filter(([, v]) => typeof v === 'number' && v > 0 && v < 10000));
  } catch { return {}; }
}

/** Sets (or, for an empty / bad value, clears) one monthly price; saves; returns the new map. */
export function setPrice(storage, prices, pid, raw) {
  const n = Math.round(Number(String(raw).replace(',', '.')) * 100) / 100;
  const next = { ...prices };
  if (n > 0 && n < 10000) next[pid] = n; else delete next[pid];
  try { storage.setItem(PRICES_KEY, JSON.stringify(next)); } catch { /* blocked: this visit only */ }
  return next;
}

/** Rows for the card: every platform with a price or recent viewing, priciest per hour first. */
export function costRows(minutes, prices) {
  const ids = [...new Set([...Object.keys(minutes), ...Object.keys(prices)])];
  return ids.map((id) => {
    const hours = Math.round(((minutes[id] || 0) / 60) * 10) / 10;
    const price = prices[id] || 0;
    return { id, hours, price, perHour: price && hours > 0 ? Math.round((price / hours) * 100 + 1e-6) / 100 : null };
  }).sort((a, b) => (b.perHour ?? -1) - (a.perHour ?? -1) || b.hours - a.hours || a.id.localeCompare(b.id));
}

export function costLine(r) {
  if (!r.price) return `${r.hours} h in 30 days · add the monthly price`;
  if (r.perHour == null) return `$${r.price.toFixed(2)} a month · not watched in 30 days`;
  return `$${r.price.toFixed(2)} a month · ${r.hours} h · $${r.perHour.toFixed(2)} an hour`;
}
