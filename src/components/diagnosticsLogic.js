// PURE: the text behind Settings → Help & FAQ → "Copy app info". It helps with a bug report, and it is
// only copied to the clipboard (nothing is sent). No show names, emails, notes or keys: only counts.
import { storageLine } from './storageLogic.js';

/** info: { state, signedIn, storage (storageUse result), userAgent, online, now (Date), standalone } */
export function diagnosticsText(info) {
  const s = info.state || {};
  const shows = Object.values(s.shows || {});
  const episodes = shows.reduce((a, sh) => a + Object.keys((sh && sh.watched) || {}).length, 0);
  const movies = Array.isArray(s.movies) ? s.movies : [];
  return [
    'WatchNext app info',
    `Time: ${info.now instanceof Date ? info.now.toISOString() : ''}`,
    `Shows: ${shows.length} (${shows.filter((x) => x && x.followed).length} followed), episodes ticked: ${episodes}`,
    `Movies: ${movies.filter((m) => m && m.status === 'watched').length} watched, ${movies.filter((m) => m && m.status === 'planned').length} on the Watchlist`,
    `TMDB key set: ${s.settings && s.settings.tmdbKey ? 'yes' : 'no'}`,
    `Signed in for sync: ${info.signedIn ? 'yes' : 'no'}`,
    `Online: ${info.online ? 'yes' : 'no'}, installed as an app: ${info.standalone ? 'yes' : 'no'}`,
    info.storage ? storageLine(info.storage).text : 'Storage: unknown',
    `Browser: ${info.userAgent || 'unknown'}`,
  ].join('\n');
}
