// PURE (storage passed in): "Weekly time budget" on Stats → Overview, e.g. "8 hours a week" with a
// progress bar. The week is Monday to Sunday, your local days. Minutes are counted like the rest of
// Stats: each viewing on its own day (viewingDates), an episode's w.min (else 40), a film's
// runtimeMin (else 110). The budget is saved on this device only.
import { viewingDates, doneDates } from './viewingDates.js';
import { localDate } from './csvExport.js';

export const BUDGET_KEY = 'watchnext-week-budget-v1';

/** 'YYYY-MM-DD' -> that week's Monday. */
export function mondayOf(day) {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
}

/** Minutes watched from Monday up to today. */
export function weekMinutes(shows, movies, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today || '')) return 0;
  const from = mondayOf(today);
  const inWeek = (iso) => { const d = localDate(iso || ''); return d >= from && d <= today; };
  let min = 0;
  for (const s of Object.values(shows || {})) {
    if (!s || typeof s !== 'object') continue;
    const done = doneDates(s);
    for (const [k, w] of Object.entries(s.watched || {})) {
      if (!w) continue;
      for (const v of viewingDates(w, done[k])) if (inWeek(v.at)) min += w.min || 40;
    }
  }
  for (const m of Array.isArray(movies) ? movies : []) {
    if (m && (m.status || 'watched') === 'watched' && inWeek(m.watchedAt)) min += m.runtimeMin || 110;
  }
  return min;
}

export function readBudget(storage) {
  try { const h = Number(storage.getItem(BUDGET_KEY)); return h > 0 && h <= 168 ? h : 0; } catch { return 0; }
}
export function saveBudget(storage, hours) {
  const h = Math.round(Number(hours) * 2) / 2; // half hours
  const ok = h > 0 && h <= 168 ? h : 0;
  try { if (ok) storage.setItem(BUDGET_KEY, String(ok)); else storage.removeItem(BUDGET_KEY); } catch { /* blocked: this visit only */ }
  return ok;
}

/** The card's words: { pct, line } for minutes watched against a budget in hours. */
export function budgetLine(minutes, hours) {
  const h = Math.round(minutes / 6) / 10; // one decimal
  const left = Math.round((hours * 60 - minutes) / 6) / 10;
  return {
    pct: hours ? Math.min(100, Math.round((minutes / (hours * 60)) * 100)) : 0,
    line: `${h} of ${hours} h this week · ${left > 0 ? `${left} h left` : left === 0 ? 'right on budget' : `${-left} h over`}`,
  };
}
