// "Snooze a show": hidden from Continue watching for 2 weeks.
//   node tests/unit/snooze.test.mjs
import assert from 'node:assert/strict';
import { snoozeDate, isSnoozed } from '../../src/components/snoozeLogic.js';
import { buildUpNext } from '../../src/components/upnextLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };

t('snooze ends 14 days later, across a month and a year', () => {
  assert.equal(snoozeDate('2027-01-02'), '2027-01-16');
  assert.equal(snoozeDate('2026-12-25'), '2027-01-08');
  assert.equal(snoozeDate('bad'), null);
});
t('snoozed until the end day, not on it', () => {
  assert.equal(isSnoozed({ snoozeUntil: '2027-01-16' }, '2027-01-15'), true);
  assert.equal(isSnoozed({ snoozeUntil: '2027-01-16' }, '2027-01-16'), false);
  assert.equal(isSnoozed({ snoozeUntil: null }, '2027-01-02'), false);
  assert.equal(isSnoozed({}, '2027-01-02'), false);
  assert.equal(isSnoozed(null, '2027-01-02'), false);
});
t('a snoozed show leaves Continue watching but stays on the way', () => {
  const show = (extra) => ({ name: 'X', followed: true, totalEpisodes: 4, seasons: [{ n: 1, count: 4 }], watched: { '1x1': {} }, nextAir: { season: 1, episode: 4, date: '2027-01-05' }, ...extra });
  const h = { watchedCount: (s) => Object.keys(s.watched).length, lastWatchDate: () => '' };
  const a = buildUpNext([['a', show({ snoozeUntil: '2027-01-16' })], ['b', show({})]], '2027-01-02', h);
  assert.deepEqual(a.cont.map((c) => c.id), ['b']);
  assert.deepEqual(a.items.map((c) => c.id).sort(), ['a', 'b']);
  const later = buildUpNext([['a', show({ snoozeUntil: '2027-01-16' })]], '2027-01-16', h);
  assert.deepEqual(later.cont.map((c) => c.id), ['a']);
});

console.log(`\n${n} snooze tests passed`);
