// PURE (storage passed in): "What's new", a short sheet shown once after an update.
// To announce a new release: change WHATS_NEW.id and its items. The sheet opens once on a device that
// saw an older list. A device that never saw one (a new user, or the first release with this sheet) is
// just marked as seen, so nothing pops up there. Saved on this device only.
// Help → "What's new" shows the same list.

export const WHATS_NEW_KEY = 'watchnext-whatsnew-seen-v1';

export const WHATS_NEW = {
  id: '2027-01',
  items: [
    'Up Next: “On this day” shows what you watched on this date in earlier years.',
    'Up Next: “Still watching?” asks about shows you have not watched for 60 days.',
    'Stats → Habits: “By time of day” shows when you usually watch.',
    'Settings: a “For Letterboxd” file for your films, and how much storage WatchNext uses on this device.',
  ],
};

const read = (storage) => { try { return storage.getItem(WHATS_NEW_KEY) || ''; } catch { return ''; } };
export function markWhatsNewSeen(storage) { try { storage.setItem(WHATS_NEW_KEY, WHATS_NEW.id); } catch { /* storage full or blocked: shows again next time */ } }

/** On app start: true when the sheet should open (an older list was seen here). Otherwise marks this one seen. */
export function whatsNewOnStart(storage) {
  const seen = read(storage);
  if (seen === WHATS_NEW.id) return false;
  markWhatsNewSeen(storage);
  return !!seen;
}
