// PURE: "Snooze a show" (⋯ menu on the show page) hides it from Up Next's Continue watching for
// 2 weeks. The show keeps `snoozeUntil: 'YYYY-MM-DD'` (it syncs with the show), null after "Unsnooze".
// "On the way" still lists its new episodes.

export const SNOOZE_SHOW_DAYS = 14;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** today 'YYYY-MM-DD' -> the day the snooze ends, or null for a bad date. */
export function snoozeDate(today, days = SNOOZE_SHOW_DAYS) {
  if (!ISO.test(today || '')) return null;
  const [y, m, d] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** True while the show is snoozed (the end day itself shows it again). */
export const isSnoozed = (show, today) => !!show && ISO.test(show.snoozeUntil || '') && show.snoozeUntil > today;
