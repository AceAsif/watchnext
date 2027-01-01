// PURE: "Catch-up plan" on the show page: finish the episodes left by a date you pick.
const dayNum = (ds) => { const [y, m, d] = ds.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** left: episodes left; hrs: hours left (0 if unknown); today, by: 'YYYY-MM-DD'.
 *  Returns null for bad input, { late: true } for a date that is today or past, else
 *  { days, perDay, minsPerDay } (today counts, the target day does not). */
export function catchUpPlan(left, hrs, today, by) {
  if (!(left > 0) || !ISO.test(today || '') || !ISO.test(by || '')) return null;
  const days = dayNum(by) - dayNum(today);
  if (days < 1) return { late: true };
  return { days, perDay: Math.ceil(left / days), minsPerDay: hrs > 0 ? Math.round((hrs * 60) / days) : 0 };
}

export function catchUpText(p) {
  if (!p) return '';
  if (p.late) return 'Pick a day after today.';
  const eps = p.perDay === 1 ? '1 episode' : `${p.perDay} episodes`;
  return `${eps} a day for ${p.days} day${p.days === 1 ? '' : 's'}${p.minsPerDay ? ` (about ${p.minsPerDay} min a day)` : ''}.`;
}
