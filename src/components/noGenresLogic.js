// "Never suggest" genres for Discover: cards with any of these genres are left out.
// Saved on this device only (like "Keep" on Still watching?). Genre keys are tasteLogic's GENRE_LABEL keys.
import { GENRE_LABEL } from './tasteLogic.js';

export const NO_GENRES_KEY = 'watchnext-discover-nogenres-v1';

export function readNoGenres(storage) {
  try {
    const v = JSON.parse(storage.getItem(NO_GENRES_KEY) || '[]');
    return Array.isArray(v) ? v.filter((k) => GENRE_LABEL[k]) : [];
  } catch { return []; }
}

/** Turns one genre on or off, saves, returns the new list. */
export function toggleNoGenre(storage, list, key) {
  const next = list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
  try { storage.setItem(NO_GENRES_KEY, JSON.stringify(next)); } catch { /* storage full: kept for this visit only */ }
  return next;
}

/** True when a Discover card should be left out. card.g: its genre keys. */
export const blockedByGenre = (card, list) => list.length > 0 && (card.g || []).some((k) => list.includes(k));
