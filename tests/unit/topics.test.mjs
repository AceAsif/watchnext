// Discover → Topics (pure logic).   node tests/unit/topics.test.mjs
import assert from 'node:assert/strict';
import { TOPICS, topicParams, topicItems, kindsFor, MIN_VOTES, PER_KIND } from '../../src/components/topicsLogic.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const finance = TOPICS.find((x) => x.id === 'finance');

t('Finance and Geopolitics exist, each with unique numeric keyword ids', () => {
  assert.deepEqual(TOPICS.map((x) => x.name), ['Finance', 'Geopolitics']);
  for (const topic of TOPICS) {
    assert.ok(topic.keywords.length >= 5);
    const ids = topic.keywords.map(([id]) => id);
    assert.ok(ids.every(Number.isInteger)); assert.equal(new Set(ids).size, ids.length);
  }
});
t('params: keywords OR-ed, most popular first, a vote floor, no adult titles', () => {
  const p = topicParams(finance);
  assert.equal(p.with_keywords, '177493|187243|5636|165193|6126|184116|230932');
  assert.equal(p.sort_by, 'popularity.desc'); assert.equal(p['vote_count.gte'], MIN_VOTES); assert.equal(p.include_adult, 'false');
  assert.equal(p.with_genres, undefined); assert.equal(p.with_watch_providers, undefined);
});
t('params: Documentaries only adds genre 99; On my services adds providers in your region', () => {
  const p = topicParams(finance, { docsOnly: true, providerIds: [8, 337], region: 'AU' });
  assert.equal(p.with_genres, '99');
  assert.deepEqual([p.watch_region, p.with_watch_providers, p.with_watch_monetization_types], ['AU', '8|337', 'flatrate']);
});
t('items: owned and hidden titles left out, names and years for both kinds, capped', () => {
  const raw = [
    { id: 1, name: 'Billions', poster_path: '/b.jpg', first_air_date: '2016-01-17' },
    { id: 2, name: 'Industry', poster_path: null, first_air_date: '2020-11-09' },
    { id: 3, name: 'Owned' }, { id: 4, name: 'Hidden' }, { id: 5 }, { id: 6, name: 'Adult', adult: true }, null,
  ];
  const items = topicItems(raw, 'tv', new Set(['tv:3', 'tv:4']));
  assert.deepEqual(items.map((i) => [i.key, i.name, i.year, i.poster]), [['tv:1', 'Billions', '2016', '/b.jpg'], ['tv:2', 'Industry', '2020', null]]);
  assert.equal(topicItems([{ id: 9, title: 'Margin Call', release_date: '2011-10-20' }], 'movie')[0].name, 'Margin Call');
  assert.equal(topicItems(Array.from({ length: 30 }, (_, i) => ({ id: i, title: 'M' + i })), 'movie').length, PER_KIND);
  assert.deepEqual(topicItems(undefined, 'tv'), []);
});
t('kinds: Both asks for shows and movies', () => {
  assert.deepEqual(kindsFor('both'), ['tv', 'movie']); assert.deepEqual(kindsFor('tv'), ['tv']); assert.deepEqual(kindsFor('movie'), ['movie']);
});

console.log(`\n${n} topics tests passed`);
