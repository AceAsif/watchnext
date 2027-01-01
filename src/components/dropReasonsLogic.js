// PURE: "Drop reasons". On a dropped show's page you can pick why you dropped it (saved on the show
// as `dropReason`, synced with it). Stats → Breakdown counts the reasons.

export const DROP_REASONS = ['Got boring', 'Too slow', 'Lost interest', 'Cancelled', 'Too long', 'Not for me'];

/** Bar rows for Stats: dropped shows by reason, most first, "No reason" last. [] when no reason is set. */
export function dropReasonRows(shows) {
  const count = {};
  let none = 0;
  for (const s of Object.values(shows || {})) {
    if (!s || s.dropped !== true) continue;
    if (DROP_REASONS.includes(s.dropReason)) count[s.dropReason] = (count[s.dropReason] || 0) + 1;
    else none++;
  }
  const rows = Object.entries(count).map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || DROP_REASONS.indexOf(a.label) - DROP_REASONS.indexOf(b.label));
  return rows.length ? (none ? [...rows, { label: 'No reason', value: none }] : rows) : [];
}
