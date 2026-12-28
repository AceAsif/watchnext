// PURE: Discover → Topics (Finance, Geopolitics …). A topic is a few TMDB keywords, matched with OR.
// Keyword ids were checked against TMDB on 27 Dec 2026 (each one's top titles looked on-topic).
// Left out on purpose: "economics" (mostly anime), "politics" (talk shows, Star Wars), "war" (too broad),
// "espionage" (action spy titles like Reacher; dropped by the owner, 28 Dec).
// To add a topic: one more entry below.

export const TOPICS = [
  {
    id: 'finance',
    name: 'Finance',
    keywords: [
      [177493, 'stock market'], [187243, 'stock market crash'], [5636, 'wall street'], [165193, 'financial crisis'],
      [6126, 'banking'], [184116, 'hedge fund'], [230932, 'investment bank'],
    ],
  },
  {
    id: 'geopolitics',
    name: 'Geopolitics',
    keywords: [
      [214608, 'geopolitics'], [222998, 'international relations'], [188712, 'diplomacy'], [4529, 'diplomat'],
      [2106, 'cold war'],
    ],
  },
];

export const MIN_VOTES = 20; // cuts most of the odd titles that user-added keywords bring in
export const PER_KIND = 20;
const DOCUMENTARY = 99; // TMDB's Documentary genre id, the same for shows and movies

// Parameters for TMDB /discover/{tv|movie}. providerIds = your services' TMDB ids (empty = any).
export function topicParams(topic, { docsOnly = false, providerIds = [], region = 'AU' } = {}) {
  const p = {
    with_keywords: topic.keywords.map(([id]) => id).join('|'),
    sort_by: 'popularity.desc',
    'vote_count.gte': MIN_VOTES,
    include_adult: 'false',
  };
  if (docsOnly) p.with_genres = String(DOCUMENTARY);
  if (providerIds.length) Object.assign(p, { watch_region: region, with_watch_providers: providerIds.join('|'), with_watch_monetization_types: 'flatrate' });
  return p;
}

// TMDB results → tiles, minus what you own or hid ("tv:123" keys, like the rest of Discover).
export function topicItems(results, kind, exclude = new Set()) {
  const out = [];
  for (const r of Array.isArray(results) ? results : []) {
    const name = r && (kind === 'tv' ? r.name : r.title);
    if (!r || r.id == null || !name || r.adult) continue;
    const key = `${kind}:${r.id}`;
    if (exclude.has(key)) continue;
    const date = (kind === 'tv' ? r.first_air_date : r.release_date) || '';
    out.push({ key, kind, id: r.id, name: String(name), poster: r.poster_path || null, year: date.slice(0, 4) });
    if (out.length >= PER_KIND) break;
  }
  return out;
}

// Which kinds to ask TMDB for: 'both' | 'tv' | 'movie'.
export const kindsFor = (show) => (show === 'tv' ? ['tv'] : show === 'movie' ? ['movie'] : ['tv', 'movie']);
