// PURE: "Episode reaction card": a share image for one episode (your reaction, rating and note).
// Drawn by finishCardRender.js with the same layout as the "You finished" card; these are its words.
import { reactionById } from '../store/notes.js';
import { ratingOf } from '../store/epRatings.js';
import { starText } from './finishCardLogic.js';

const pad2 = (n) => String(n).padStart(2, '0');
export const epCode = (key) => { const [s, e] = String(key).split('x').map(Number); return `S${pad2(s)}·E${pad2(e)}`; };

/** show: the show record, key '1x2', epName: TMDB episode title. null when there is nothing to share. */
export function episodeFacts(show, key, epName = '') {
  const note = (show && show.notes && show.notes[key]) || {};
  const react = reactionById(note.react);
  const rating = ratingOf(show, key);
  const text = typeof note.text === 'string' ? note.text.trim() : '';
  if (!react && !rating && !text) return null;
  return {
    name: String((show && show.name) || 'Untitled'),
    poster: (show && show.poster) || null,
    rating,
    label: `${epCode(key)}${epName ? ` · ${String(epName).toUpperCase()}` : ''}`.slice(0, 48),
    cells: react ? [[react.emoji, react.label.toUpperCase()]] : [],
    datesLine: text ? `“${text}”` : '',
    code: epCode(key),
    epName: String(epName || ''),
    reaction: react ? react.label : '',
    text,
  };
}

export function episodeShareLine(f) {
  return [`${f.name} ${f.code}${f.epName ? ` (${f.epName})` : ''}:`, f.reaction, f.rating ? starText(f.rating) : '', f.text ? `“${f.text}”` : '']
    .filter(Boolean).join(' ');
}

export const episodeFileName = (f) => {
  const slug = f.name.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return `watchnext-${slug || 'show'}-${f.code.replace('·', '').toLowerCase()}.png`;
};
