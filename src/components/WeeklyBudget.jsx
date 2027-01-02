import React, { useState } from 'react';
import { Section } from './StatsUI.jsx';
import { Bar } from './ui.jsx';
import { weekMinutes, readBudget, saveBudget, budgetLine } from './weeklyBudgetLogic.js';

// Stats → Overview: "Weekly time budget" (weeklyBudgetLogic.js). Saved on this device only.
export default function WeeklyBudget({ shows, movies, today }) {
  const [hours, setHours] = useState(() => readBudget(window.localStorage));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const save = () => { setHours(saveBudget(window.localStorage, draft)); setEditing(false); };
  const { pct, line } = budgetLine(weekMinutes(shows, movies, today), hours);
  return (
    <Section title="Weekly time budget" className="sd-wbudget">
      <div className="sd-card sd-pad">
        {hours > 0 && !editing ? (
          <>
            <p className="sd-setp" style={{ marginTop: 0 }} data-testid="budget-line">{line}</p>
            <Bar value={pct} color={pct >= 100 ? 'var(--teal)' : 'var(--amber)'} />
            <button type="button" className="sd-linkbtn" style={{ marginTop: 10 }} onClick={() => { setDraft(String(hours)); setEditing(true); }}>Change</button>
          </>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="wb-hours" className="sd-setp" style={{ margin: 0 }}>Hours a week</label>
            <input id="wb-hours" className="sd-select" style={{ width: 90 }} type="number" min="0" max="168" step="0.5" inputMode="decimal"
              value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="8" />
            <button type="submit" className="sd-btn">{hours > 0 ? 'Save' : 'Set'}</button>
          </form>
        )}
      </div>
    </Section>
  );
}
