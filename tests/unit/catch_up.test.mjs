import assert from 'node:assert/strict';
import { catchUpPlan, catchUpText } from '../../src/components/catchUpLogic.js';
let n = 0;
assert.deepEqual(catchUpPlan(20, 600, '2027-01-02', '2027-01-12'), { days: 10, perDay: 2, minsPerDay: 60 }); n++;
assert.equal(catchUpPlan(21, 0, '2027-01-02', '2027-01-12').perDay, 3); n++; // rounds up
assert.deepEqual(catchUpPlan(5, 2, '2027-01-02', '2027-01-02'), { late: true }); n++;
assert.deepEqual(catchUpPlan(5, 2, '2027-01-02', '2026-12-30'), { late: true }); n++;
assert.equal(catchUpPlan(0, 0, '2027-01-02', '2027-01-12'), null); n++;
assert.equal(catchUpPlan(5, 0, '2027-01-02', ''), null); n++;
// one 40-min episode over 2 days: 20 min a day, not a rounded hour
assert.equal(catchUpPlan(1, 40, '2027-01-02', '2027-01-04').minsPerDay, 20); n++;
// across a month and the Feb end
assert.equal(catchUpPlan(28, 0, '2027-02-01', '2027-03-01').days, 28); n++;
assert.equal(catchUpText({ days: 10, perDay: 2, minsPerDay: 60 }), '2 episodes a day for 10 days (about 60 min a day).'); n++;
assert.equal(catchUpText({ days: 1, perDay: 1, minsPerDay: 0 }), '1 episode a day for 1 day.'); n++;
assert.equal(catchUpText({ late: true }), 'Pick a day after today.'); n++;
console.log(`${n} tests passed`);
