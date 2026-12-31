// "Still watching?" on Up Next: a show untouched for 60+ days, Keep hides it, Drop drops it.
// Date pinned to 1 Jan 2027, 09:00 Hobart.
//   node shot/browser/stale.mjs   (after node shot/build-test-dists.mjs)
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { workPath, browserFile, APP_DIST } from '../../tests/paths.mjs';
import { launchBrowser } from './launch.mjs';

const DIST = APP_DIST;
const OUT = workPath('out-stale');
fs.mkdirSync(OUT, { recursive: true });
const fontsCss = fs.readFileSync(browserFile('fonts.css'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(DIST, p);
  if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(4177, r));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const FIXED_ISO = '2026-12-31T22:00:00.000Z';   // Fri 1 Jan 2027, 09:00 Hobart

const base = { followed: true, poster: null, status: 'Returning Series', providers: [], lastSynced: '2026-12-01T00:00:00Z', runtimeMin: 40, genres: [], seasons: [{ n: 1, count: 10 }], totalEpisodes: 10 };
const W = (to, at) => Object.fromEntries(Array.from({ length: to }, (_, i) => [`1x${i + 1}`, { at, min: 40, n: 1 }]));
const SHOWS = {
  'tmdb:1': { ...base, name: 'Forgotten Show', tmdbId: 1, watched: W(3, '2026-09-01T10:00:00.000Z') },
  'tmdb:2': { ...base, name: 'Fresh Show', tmdbId: 2, watched: W(3, '2026-12-28T10:00:00.000Z') },
};
const browser = await launchBrowser(puppeteer);
const problems = [];
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
let checks = 0;
const ok = (c, msg) => { assert.ok(c, msg); checks++; };

async function open(state) {
  const page = await browser.newPage();
  await page.emulateTimezone('Australia/Hobart');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push(`console.error: ${m.text()}`); });
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('http://localhost:4177')) return r.continue();
    if (u.includes('fonts.googleapis.com')) return r.respond({ status: 200, contentType: 'text/css', body: fontsCss });
    if (u.includes('image.tmdb.org')) return r.respond({ status: 200, contentType: 'image/png', body: PNG });
    if (u.includes('api.themoviedb.org')) return r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ episodes: [], results: [] }) });
    return r.abort();
  });
  await page.evaluateOnNewDocument((s, fixed) => {
    if (!sessionStorage.getItem('__seeded')) { localStorage.setItem('watchnext-state-v1', JSON.stringify(s)); sessionStorage.setItem('__seeded', '1'); }
    const RealDate = Date; const start = RealDate.now(); const b = RealDate.parse(fixed);
    class FakeDate extends RealDate {
      constructor(...a) { if (a.length === 0) super(b + (RealDate.now() - start)); else super(...a); }
      static now() { return b + (RealDate.now() - start); }
    }
    window.Date = FakeDate;
  }, state, FIXED_ISO);
  await page.goto('http://localhost:4177/', { waitUntil: 'networkidle0' });
  await wait(600);
  return page;
}
const card = (p) => p.evaluate(() => { const s = document.querySelector('.sd-stale'); return s ? s.innerText : null; });
const state = { shows: SHOWS, movies: [], settings: { tmdbKey: 'TESTKEY' } };

let p = await open(state);
let t = await card(p);
ok(t && /Forgotten Show/.test(t) && !/Fresh Show/.test(t), 'only the 60+ day show');
ok(/122 days since you watched it/.test(t), 'days shown');
ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll at 390px');
await p.screenshot({ path: `${OUT}/01_stale.png` });
// Keep: hidden now and after a reload (device-only choice).
await p.evaluate(() => [...document.querySelectorAll('.sd-stale button')].find((b) => b.innerText === 'Keep').click());
await wait(300);
ok((await card(p)) === null, 'Keep hides it');
await p.reload({ waitUntil: 'networkidle0' }); await wait(600);
ok((await card(p)) === null, 'still hidden after reload');
await p.close();
// Drop: the show is dropped in the library.
p = await open(state);
await p.evaluate(() => localStorage.removeItem('watchnext-stale-kept-v1'));   // forget the Keep from above
await p.reload({ waitUntil: 'networkidle0' }); await wait(600);
await p.evaluate(() => [...document.querySelectorAll('.sd-stale button')].find((b) => b.innerText === 'Drop').click());
await wait(400);
ok(await p.evaluate(() => JSON.parse(localStorage.getItem('watchnext-state-v1')).shows['tmdb:1'].dropped === true), 'Drop drops the show');
ok((await card(p)) === null, 'card gone after Drop');
await p.close();

await browser.close(); server.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log(`${checks} checks passed`);
console.log('PROBLEMS: none');
