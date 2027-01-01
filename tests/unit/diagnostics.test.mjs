import assert from 'node:assert/strict';
import { diagnosticsText } from '../../src/components/diagnosticsLogic.js';

let n = 0;
const state = {
  shows: { a: { name: 'Secret Show', followed: true, watched: { s1e1: 1, s1e2: 1 } }, b: { name: 'Other', watched: {} } },
  movies: [{ title: 'Hidden Film', status: 'watched' }, { status: 'planned' }, { status: 'planned' }],
  settings: { tmdbKey: 'abc123secret' },
};
const t = diagnosticsText({ state, signedIn: true, storage: { library: 1024, other: 2048, total: 3072 }, userAgent: 'TestUA', online: true, now: new Date('2027-01-02T00:00:00Z'), standalone: false });
assert.match(t, /Shows: 2 \(1 followed\), episodes ticked: 2/); n++;
assert.match(t, /Movies: 1 watched, 2 on the Watchlist/); n++;
assert.match(t, /TMDB key set: yes/); n++;
assert.match(t, /Signed in for sync: yes/); n++;
assert.match(t, /Browser: TestUA/); n++;
// no names or keys leak
assert.ok(!/Secret Show|Hidden Film|abc123secret/.test(t)); n++;
// empty state does not throw
const e = diagnosticsText({});
assert.match(e, /Shows: 0/); assert.match(e, /Storage: unknown/); n++;
console.log(`${n} tests passed`);
