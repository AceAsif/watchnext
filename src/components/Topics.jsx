import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store/useStore.js';
import { addShowToWatchlist, addMovieToWatchlist } from '../store/db.js';
import { useServicesPrefs } from '../store/servicesPrefs.js';
import { img, showDetails, movieDetails, discoverTitles, movieProviderList } from '../api/tmdb.js';
import { ownedKeys } from './discoverEngine.js';
import { hiddenKeySet } from './hiddenLogic.js';
import { myProviderIds } from './movieNightLogic.js';
import { TOPICS, topicParams, topicItems, kindsFor } from './topicsLogic.js';
import TitleInfoSheet from './TitleInfoSheet.jsx';
import { notifyError, reason } from './appDialogs.js';

// Discover → Topics: titles about a subject (topicsLogic.js). TMDB is asked only when you pick a
// topic or change a filter, never when Discover opens. Filters start fresh on every visit.
const SHOW_OPTS = [['both', 'Both'], ['tv', 'Shows'], ['movie', 'Movies']];

export default function Topics() {
  const state = useStore();
  const svc = useServicesPrefs();
  const mine = Array.isArray(svc.mine) ? svc.mine : [...(svc.mine || [])];
  const [topic, setTopic] = useState(null);
  const [show, setShow] = useState('both');
  const [docsOnly, setDocsOnly] = useState(false);
  const [onMine, setOnMine] = useState(mine.length > 0);
  const [res, setRes] = useState(null); // { tv: [raw], movie: [raw] } for the current choice
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [adding, setAdding] = useState(null);
  const providers = useRef(null); // your services' TMDB ids, looked up once per visit
  const ask = useRef(0);

  useEffect(() => {
    if (!topic) return;
    const n = ++ask.current; // only the latest choice may fill the list
    setBusy(true); setError(null);
    (async () => {
      let providerIds = [];
      if (onMine && mine.length) {
        if (!providers.current) providers.current = myProviderIds((await movieProviderList(svc.region)).results, mine);
        providerIds = providers.current;
      }
      const t = TOPICS.find((x) => x.id === topic);
      const params = topicParams(t, { docsOnly, providerIds, region: svc.region });
      const out = {};
      for (const kind of kindsFor(show)) out[kind] = ((await discoverTitles(kind, params)) || {}).results || [];
      if (n === ask.current) setRes(out);
    })()
      .catch((e) => { if (n === ask.current) setError(`Couldn’t load titles: ${reason(e)}. Try again.`); })
      .finally(() => { if (n === ask.current) setBusy(false); });
  }, [topic, show, docsOnly, onMine]); // eslint-disable-line react-hooks/exhaustive-deps

  const exclude = useMemo(() => { const s = ownedKeys(state); for (const k of hiddenKeySet(state.hidden)) s.add(k); return s; }, [state.shows, state.movies, state.hidden]); // eslint-disable-line react-hooks/exhaustive-deps
  const lists = res ? kindsFor(show).map((kind) => [kind, topicItems(res[kind], kind, exclude)]) : [];

  async function add(c) {
    setAdding(c.key);
    try {
      if (c.kind === 'tv') addShowToWatchlist(await showDetails(c.id));
      else addMovieToWatchlist(await movieDetails(c.id));
      setPreview(null);
    } catch (e) {
      notifyError(`Couldn’t add “${c.name}” to your watchlist: ${reason(e)}. Try again.`);
    } finally {
      setAdding(null);
    }
  }

  const pick = (id) => setTopic((t) => (t === id ? null : id));
  return (
    <section className="sd-topics" aria-label="Topics" data-testid="topics">
      <div className="sd-disc-rowhead"><h3>Topics</h3><span className="sd-sub">Shows and movies about a subject</span></div>
      <div className="sd-topics-chips">
        {TOPICS.map((t) => (
          <button key={t.id} type="button" className={'sd-chipbtn' + (topic === t.id ? ' active' : '')} aria-pressed={topic === t.id} onClick={() => pick(t.id)}>{t.name}</button>
        ))}
      </div>
      {topic && (
        <>
          <div className="sd-topics-chips" role="group" aria-label="Filters">
            {SHOW_OPTS.map(([v, label]) => (
              <button key={v} type="button" className={'sd-chipbtn' + (show === v ? ' active' : '')} aria-pressed={show === v} onClick={() => setShow(v)}>{label}</button>
            ))}
          </div>
          <div className="sd-topics-chips" role="group" aria-label="More filters">
            <button type="button" className={'sd-chipbtn' + (docsOnly ? ' active' : '')} aria-pressed={docsOnly} onClick={() => setDocsOnly((v) => !v)}>Documentaries only</button>
            {mine.length > 0 && (
              <button type="button" className={'sd-chipbtn' + (onMine ? ' active' : '')} aria-pressed={onMine} onClick={() => setOnMine((v) => !v)}>On my services</button>
            )}
          </div>
          {busy && <p className="sd-sub" role="status">Looking on TMDB…</p>}
          {error && <p className="sd-sub" role="alert">{error}</p>}
          {!busy && !error && lists.map(([kind, items]) => (
            <div className="sd-disc-row" key={kind} data-kind={kind}>
              <div className="sd-disc-rowhead"><h3>{kind === 'tv' ? 'Shows' : 'Movies'}</h3></div>
              {items.length === 0
                ? <p className="sd-sub">Nothing new here with these filters.</p>
                : (
                  <div className="sd-disc-strip">
                    {items.map((c) => (
                      <div className="sd-disc-card" key={c.key} data-topic-key={c.key}>{/* not data-key: Discover's seen tracker counts only its own cards */}
                        <span className="sd-tilebtn-art">
                          <button type="button" className="sd-disc-open" onClick={() => setPreview(c)} aria-label={`About ${c.name}`}>
                            {c.poster ? <img src={img(c.poster, 'w342')} alt="" loading="lazy" /> : null}
                          </button>
                        </span>
                        <span className="sd-tilebtn-name" title={c.name}>{c.name}</span>
                        <span className="sd-pick-why">{c.year}</span>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          ))}
        </>
      )}
      {preview && (
        <TitleInfoSheet
          kind={preview.kind}
          title={{ tmdbId: preview.id, name: preview.name, poster: preview.poster, year: preview.year }}
          note="Not in your library"
          testId="topic-info"
          onClose={() => setPreview(null)}
          actions={(
            <button type="button" className="sd-btn primary" disabled={adding === preview.key} onClick={() => add(preview)}>
              {adding === preview.key ? 'Adding…' : '＋ Watchlist'}
            </button>
          )}
        />
      )}
    </section>
  );
}
