import React, { useRef, useState } from 'react';
import { MediaRow } from './LibraryUI.jsx';
import { fmtDay } from './statsLogic.js';
import { hasKey, movieReleaseDates } from '../api/tmdb.js';
import { digitalDate, loadRadar, saveRadar, needsCheck, radarRows } from './releaseRadarLogic.js';
import { localISODate } from './showLogic.js';

// Watchlist → "Release radar": when your watchlist films come out digitally (releaseRadarLogic.js).
// Nothing is looked up until you tap "Check release dates".
export default function ReleaseRadar({ movies, region }) {
  const store = () => { try { return window.localStorage; } catch { return null; } };
  const [cache, setCache] = useState(() => (store() ? loadRadar(store()) : {}));
  const [busy, setBusy] = useState(null); // { done, total } while checking
  const alive = useRef(true);
  React.useEffect(() => () => { alive.current = false; }, []);
  const today = localISODate();
  const planned = (movies || []).filter((m) => m && m.status === 'planned' && m.tmdbId != null);
  if (!planned.length || !hasKey()) return null;
  const todo = needsCheck(movies, cache, region);
  const rows = radarRows(movies, cache, today);

  async function check() {
    const queue = [...todo];
    let next = { ...cache };
    let done = 0;
    setBusy({ done, total: queue.length });
    const worker = async () => {
      while (queue.length) {
        const m = queue.shift();
        try {
          const digital = digitalDate(await movieReleaseDates(m.tmdbId), region); // await first: 3 workers share `next`
          next = { ...next, [m.tmdbId]: { at: new Date().toISOString(), region, digital } };
        } catch { /* offline or TMDB busy: tried again next time */ }
        done++;
        if (alive.current) setBusy({ done, total: todo.length });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (store()) saveRadar(store(), next);
    if (!alive.current) return;
    setCache(next);
    setBusy(null);
  }

  return (
    <section className="sd-sec2 sd-radar" data-testid="release-radar">
      <div className="sd-sec2-head">
        <span className="sd-lbl" aria-live="polite">{busy ? `Checking ${busy.done}/${busy.total}` : 'Release radar · at home'}</span>
        {todo.length > 0 && (
          <button type="button" className="sd-linkbtn" disabled={!!busy} onClick={check} data-testid="radar-check">Check release dates</button>
        )}
      </div>
      {rows.length > 0 ? (
        <div className="sd-card">
          {rows.map((r, i) => (
            <MediaRow key={r.tmdbId} sep={i > 0} path={r.poster} name={r.name}>
              <span className="sd-mrow-name">{r.name}</span>
              <span className="sd-mrow-meta" style={r.out ? { color: 'var(--teal)' } : undefined}>{r.out ? 'Out now at home' : 'At home'} · {fmtDay(r.day)}{r.region === 'US' && region !== 'US' ? ' (US date)' : ''}</span>
            </MediaRow>
          ))}
        </div>
      ) : (
        <p className="sd-setp" style={{ margin: 0 }}>
          {todo.length ? 'Tap “Check release dates” to see when your watchlist films come out to rent, buy or stream.' : 'No watchlist film has a digital release date coming up.'}
        </p>
      )}
    </section>
  );
}
