// "Drop reasons": counted for Stats → Breakdown.
//   node tests/unit/drop_reasons.test.mjs
import assert from 'node:assert/strict';
import { dropReasonRows, DROP_REASONS } from '../../src/components/dropReasonsLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };

t('counts dropped shows by reason, most first, No reason last', () => {
  const shows = {
    a: { dropped: true, dropReason: 'Too slow' },
    b: { dropped: true, dropReason: 'Got boring' },
    c: { dropped: true, dropReason: 'Too slow' },
    d: { dropped: true },
    e: { dropped: false, dropReason: 'Too slow' }, // resumed: not counted
    f: { dropped: true, dropReason: 'made up' },   // unknown text counts as no reason
  };
  assert.deepEqual(dropReasonRows(shows), [
    { label: 'Too slow', value: 2 }, { label: 'Got boring', value: 1 }, { label: 'No reason', value: 2 },
  ]);
});
t('nothing to show when no reason was ever picked', () => {
  assert.deepEqual(dropReasonRows({ a: { dropped: true } }), []);
  assert.deepEqual(dropReasonRows(null), []);
});
t('ties keep the list order', () => {
  assert.deepEqual(dropReasonRows({ a: { dropped: true, dropReason: 'Not for me' }, b: { dropped: true, dropReason: 'Got boring' } }).map((r) => r.label), ['Got boring', 'Not for me']);
  assert.equal(new Set(DROP_REASONS).size, DROP_REASONS.length);
});

console.log(`\n${n} drop reasons tests passed`);
