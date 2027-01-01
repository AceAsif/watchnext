// PURE: how much of this browser's storage WatchNext uses (Settings → Backup).
// Browsers allow about 5 MB per site and count each character as 2 bytes (UTF-16).
// "Library" is what a backup and the cloud hold; everything else is device-only caches and settings.

export const LIMIT_BYTES = 5 * 1024 * 1024;
export const NEARLY_FULL = 0.8;
const LIBRARY = new Set(['watchnext-state-v1', 'watchnext-sync-v1', 'watchnext-tombstones-v1', 'watchnext-wipe-tombstones-v1', 'watchnext-movie-tombs-v1']);

/** ls: a Storage-like object (length, key(i), getItem(k)). → { library, other, total } in bytes. */
export function storageUse(ls) {
  let library = 0, other = 0;
  try {
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (!k || !k.startsWith('watchnext-')) continue;
      const bytes = (k.length + String(ls.getItem(k) || '').length) * 2;
      if (LIBRARY.has(k)) library += bytes; else other += bytes;
    }
  } catch { /* storage blocked: report what was counted */ }
  return { library, other, total: library + other };
}

const mb = (b) => (b / (1024 * 1024)).toFixed(b < 1024 * 1024 ? 2 : 1) + ' MB';

/** One line for the Backup card, plus nearly = true at 80% of the limit. */
export function storageLine(use) {
  const nearly = use.total >= LIMIT_BYTES * NEARLY_FULL;
  const text = `Saved on this device: ${mb(use.total)} of about 5 MB (library ${mb(use.library)}, caches and settings ${mb(use.other)}).`
    + (nearly ? ' Nearly full: download a backup now.' : '');
  return { text, nearly };
}
