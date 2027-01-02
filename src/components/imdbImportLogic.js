// PURE: IMDb ratings import. IMDb's "Your ratings" export (imdb.com → Your ratings → ⋯ → Export) is a
// CSV with columns like Const, Your Rating, Date Rated, Title, Title Type, Year. Its films are turned
// into the same rows a Letterboxd export gives, so the Letterboxd import (TMDB matching, merging,
// progress, "not matched" list) does the rest. IMDb rates 1-10; WatchNext uses 0.5-5 stars, so /2.
// Only films are imported: shows and episodes on IMDb have no episode history to bring in.
import { parseCsv } from './letterboxdLogic.js';

const FILM_TYPES = new Set(['movie', 'tvmovie', 'video', 'short']); // spaces dropped: "TV Movie" and "tvMovie" both match
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** True when the CSV text looks like an IMDb ratings export. */
export function isImdbCsv(text) {
  const h = (parseCsv(String(text || '').slice(0, 2000))[0] || []).map((x) => x.trim());
  return h.includes('Const') && h.includes('Your Rating') && h.includes('Title');
}

/** records: csvRecords(text) of an IMDb export -> { watched, ratings, skipped } in Letterboxd's row shape. */
export function imdbToLetterboxd(records) {
  const watched = [];
  const ratings = [];
  let skipped = 0;
  for (const r of records || []) {
    const name = String(r.Title || '').trim();
    if (!name || !FILM_TYPES.has(String(r['Title Type'] || 'movie').replace(/\s+/g, '').toLowerCase())) { skipped++; continue; }
    const year = /^\d{4}$/.test(String(r.Year || '').trim()) ? String(r.Year).trim() : '';
    const day = String(r['Date Rated'] || '').trim();
    watched.push({ Name: name, Year: year, Date: DAY.test(day) ? day : '' });
    const n = Number(r['Your Rating']);
    if (Number.isFinite(n) && n >= 1 && n <= 10) ratings.push({ Name: name, Year: year, Rating: String(Math.round(n) / 2) });
  }
  return { watched, ratings, skipped };
}
