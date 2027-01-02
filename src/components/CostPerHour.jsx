import React, { useMemo, useState } from 'react';
import { Section, Note } from './StatsUI.jsx';
import { platformById } from './PlatformPicker.jsx';
import { recentPlatformMinutes, readPrices, setPrice, costRows, costLine } from './costPerHourLogic.js';

// Stats → Breakdown: "Cost per hour" (costPerHourLogic.js). Hidden until a show or film with a
// "Where you watch" platform was watched in the last 30 days (or a price is saved).
export default function CostPerHour({ shows, movies, today }) {
  const [prices, setPrices] = useState(() => readPrices(window.localStorage));
  const minutes = useMemo(() => recentPlatformMinutes(shows, movies, today), [shows, movies, today]);
  const rows = costRows(minutes, prices);
  if (!rows.length) return null;
  const save = (id, v) => setPrices((p) => setPrice(window.localStorage, p, id, v));
  return (
    <Section title="Cost per hour · last 30 days" className="sd-cph">
      <div className="sd-card sd-pad">
        <ul className="sd-cph-list" data-testid="cost-per-hour">
          {rows.map((r) => {
            const p = platformById(r.id);
            const label = p ? p.label : r.id;
            return (
              <li key={r.id} className="sd-cph-row">
                <span className="sd-cph-name">
                  <strong>{label}</strong>
                  <small>{costLine(r)}</small>
                </span>
                <label className="sd-cph-price">
                  <span aria-hidden="true">$</span>
                  <input className="sd-select" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00"
                    aria-label={`${label} price a month`} defaultValue={r.price || ''}
                    onBlur={(e) => save(r.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      <Note>Type what each service costs a month. Hours come from the “Where you watch” setting on each show or film. Prices are saved on this device only.</Note>
    </Section>
  );
}
