// Weekly time budget on Stats.
//   node tests/unit/weekly_budget.test.mjs
import assert from 'node:assert/strict';
process.env.TZ = 'Australia/Hobart';
const { mondayOf, weekMinutes, readBudget, saveBudget, budgetLine, BUDGET_KEY } = await import('../../src/components/weeklyBudgetLogic.js');

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };

t('the week starts on Monday', () => {
  assert.equal(mondayOf('2027-01-02'), '2026-12-28'); // Saturday
  assert.equal(mondayOf('2026-12-28'), '2026-12-28'); // Monday
  assert.equal(mondayOf('2027-01-03'), '2026-12-28'); // Sunday
});
t('counts episodes and films since Monday, local days', () => {
  const shows = { a: { watched: {
    '1x1': { at: '2026-12-28T10:00:00.000Z', min: 30 },   // Mon
    '1x2': { at: '2026-12-27T12:00:00.000Z', min: 30 },   // Sun 27 Dec 23:00 Hobart: last week
    '1x3': { at: '2026-12-27T13:30:00.000Z' },            // Mon 28 Dec 00:30 Hobart: this week, 40 min default
  } } };
  const movies = [{ status: 'watched', watchedAt: '2026-12-30T10:00:00.000Z', runtimeMin: 100 }, { status: 'planned', watchedAt: '2026-12-30T10:00:00.000Z' }];
  assert.equal(weekMinutes(shows, movies, '2027-01-02'), 30 + 40 + 100);
  assert.equal(weekMinutes(shows, movies, 'bad'), 0);
});
t('budget is saved in half hours, 0 clears it', () => {
  const s = mem();
  assert.equal(saveBudget(s, '7.8'), 8);
  assert.equal(readBudget(s), 8);
  assert.equal(saveBudget(s, ''), 0);
  assert.equal(s.m.has(BUDGET_KEY), false);
  assert.equal(saveBudget(s, '500'), 0);
});
t('the line says what is left or over', () => {
  assert.deepEqual(budgetLine(300, 8), { pct: 63, line: '5 of 8 h this week · 3 h left' });
  assert.deepEqual(budgetLine(540, 8), { pct: 100, line: '9 of 8 h this week · 1 h over' });
  assert.equal(budgetLine(480, 8).line, '8 of 8 h this week · right on budget');
});

console.log(`\n${n} weekly budget tests passed`);
