// "Flight mode" on Up Next: download the posters of everything on Up Next now, so they show with no
// internet later. The service worker (public/sw.js) keeps every poster it fetches, so this only has
// to fetch them once. Sizes: w92 (Up Next rows) and w185 (the show page).

/** cont / items: buildUpNext(...). img(path, size) -> URL. Returns unique poster URLs. */
export function flightPosterUrls(cont, items, img) {
  const out = new Set();
  for (const { show } of [...(cont || []), ...(items || [])]) {
    if (!show || !show.poster) continue;
    out.add(img(show.poster, 'w92'));
    out.add(img(show.poster, 'w185'));
  }
  return [...out].filter(Boolean);
}

/** Fetches each URL (4 at a time). Returns how many came back. fetchFn: window.fetch. */
export async function savePosters(urls, fetchFn, at = 4) {
  let ok = 0;
  const queue = [...urls];
  const worker = async () => {
    while (queue.length) {
      const u = queue.shift();
      try { const r = await fetchFn(u, { mode: 'no-cors' }); if (r && (r.ok || r.type === 'opaque')) ok++; } catch { /* offline: skipped */ }
    }
  };
  await Promise.all(Array.from({ length: Math.min(at, queue.length) }, worker));
  return ok;
}
