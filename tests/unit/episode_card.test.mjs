// Episode reaction card: its words.
//   node tests/unit/episode_card.test.mjs
import assert from 'node:assert/strict';
import { episodeFacts, episodeShareLine, episodeFileName } from '../../src/components/episodeCardLogic.js';
import { finishStatCells, finishDatesLine, finishFacts } from '../../src/components/finishCardLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const show = { name: 'Dark', poster: '/d.jpg', notes: { '1x2': { react: 'shocked', text: 'Did not see that coming' } }, epRatings: { '1x2': { r: 4.5, at: '2026-01-01T10:00:00Z' } }, watched: { '1x2': { at: '2026-01-01T10:00:00Z' } } };

t('facts: reaction, rating and note of one episode', () => {
  const f = episodeFacts(show, '1x2', 'Lies');
  assert.equal(f.label, 'S01·E02 · LIES');
  assert.deepEqual(f.cells, [['😱', 'SHOCKED']]);
  assert.equal(f.datesLine, '“Did not see that coming”');
  assert.equal(f.code, 'S01·E02');
});
t('nothing to share: null', () => {
  assert.equal(episodeFacts({ name: 'X' }, '1x1'), null);
});
t('the finish card layout uses the episode words; the finish card is unchanged', () => {
  const f = episodeFacts(show, '1x2', 'Lies');
  assert.deepEqual(finishStatCells(f), [['😱', 'SHOCKED']]);
  assert.equal(finishDatesLine(f), '“Did not see that coming”');
  const fin = finishFacts({ name: 'Dark', watched: { '1x1': { at: '2026-01-01T10:00:00Z', min: 60 } } }, new Set());
  assert.deepEqual(finishStatCells(fin), [['1', 'EPISODE'], ['1', 'HOUR'], ['1', 'DAY']]);
});
t('share line and file name', () => {
  const f = episodeFacts(show, '1x2', 'Lies');
  assert.match(episodeShareLine(f), /^Dark S01·E02 \(Lies\): Shocked ★★★★½ “Did not see that coming”$/);
  assert.equal(episodeFileName(f), 'watchnext-dark-s01e02.png');
});

console.log(`\n${n} episode card tests passed`);
