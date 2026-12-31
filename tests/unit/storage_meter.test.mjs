// Settings → Backup: storage used on this device.
//   node tests/unit/storage_meter.test.mjs
import assert from 'node:assert/strict';
import * as S from '../../src/components/storageLogic.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const fake = (obj) => { const keys = Object.keys(obj); return { length: keys.length, key: (i) => keys[i], getItem: (k) => obj[k] }; };

t('library and other keys counted as UTF-16 bytes; other sites\' keys ignored', () => {
  const u = S.storageUse(fake({ 'watchnext-state-v1': 'x'.repeat(100), 'watchnext-scores-v1': 'y'.repeat(10), 'other-app': 'z'.repeat(999) }));
  assert.deepEqual(u, { library: (18 + 100) * 2, other: (19 + 10) * 2, total: 236 + 58 });
});
t('a blocked storage gives zeros, not an error', () => {
  assert.deepEqual(S.storageUse({ get length() { throw new Error('blocked'); } }), { library: 0, other: 0, total: 0 });
});
t('the line, and nearly full at 80%', () => {
  const small = S.storageLine({ library: 900 * 1024, other: 100 * 1024, total: 1000 * 1024 });
  assert.equal(small.text, 'Saved on this device: 0.98 MB of about 5 MB (library 0.88 MB, caches and settings 0.10 MB).');
  assert.equal(small.nearly, false);
  const big = S.storageLine({ library: 4.2 * 1048576, other: 0, total: 4.2 * 1048576 });
  assert.ok(big.nearly && big.text.endsWith('Nearly full: download a backup now.') && big.text.includes('4.2 MB of about 5 MB'));
});

console.log(`\n${n} storage meter tests passed`);
