// Flight mode: Up Next's "Save posters for offline" fetches every Up Next poster once.
// Date pinned to 2 Jan 2027, 09:00 Hobart.
//   node shot/browser/flight_mode.mjs   (after node shot/build-test-dists.mjs)
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { workPath, browserFile, APP_DIST } from '../../tests/paths.mjs';
import { launchBrowser } from './launch.mjs';

const PORT = 4310;
const DIST = APP_DIST;
const OUT = workPath('out-flight-mode');
fs.mkdirSync(OUT, { recursive: true });
const fontsCss = fs.readFileSync(browserFile('fonts.css'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(DIST, p);
  if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(PORT, r));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const FIXED_ISO = '2027-01-01T22:00:00.000Z'; // Sat 2 Jan 2027, 09:00 Hobart

const base = { followed: true, poster: null, status: 'Returning Series', providers: [], lastSynced: '2026-12-01T00:00:00Z', runtimeMin: 40, genres: [], seasons: [{ n: 1, count: 10 }], totalEpisodes: 10 };
const W = (to, at) => Object.fromEntries(Array.from({ length: to }, (_, i) => [`1x${i + 1}`, { at, min: 40, n: 1 }]));
const SHOWS = {
  'tmdb:1': { ...base, name: 'Sleepy Show', tmdbId: 1, watched: W(3, '2026-12-28T10:00:00.000Z') },
  'tmdb:2': { ...base, name: 'Awake Show', tmdbId: 2, watched: W(2, '2026-12-27T10:00:00.000Z') },
};
const browser = await launchBrowser(puppeteer);
const problems = [];
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
let checks = 0;
const ok = (c, msg) => { assert.ok(c, msg); checks++; console.log('  PASS', msg); };

async function open(state) {
  const page = await browser.newPage();
  await page.emulateTimezone('Australia/Hobart');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push(`console.error: ${m.text()}`); });
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith(`http://localhost:${PORT}`)) return r.continue();
    if (u.includes('fonts.googleapis.com')) return r.respond({ status: 200, contentType: 'text/css', body: fontsCss });
    if (u.includes('image.tmdb.org')) return r.respond({ status: 200, contentType: 'image/png', body: PNG });
    if (u.includes('api.themoviedb.org')) return r.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ episodes: [], results: [], cast: [], crew: [] }) });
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
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0' });
  await wait(600);
  return page;
}
const contNames = (p) => p.evaluate(() => [...document.querySelectorAll('.sd-controw')].map((r) => r.innerText).join(' | '));
const clickText = (p, sel, re) => p.evaluate((s, src) => { const b = [...document.querySelectorAll(s)].find((x) => new RegExp(src).test(x.innerText)); if (b) b.click(); return !!b; }, sel, re.source);

const shows = { 'tmdb:1': { ...SHOWS['tmdb:1'], poster: '/sleepy.jpg' }, 'tmdb:2': { ...SHOWS['tmdb:2'], poster: '/awake.jpg' } };
const p = await open({ shows, movies: [], settings: { tmdbKey: 'TESTKEY' } });
// the page's own request mock can't see the service worker's fetches, so go around the worker here
await p.setBypassServiceWorker(true); await p.reload({ waitUntil: 'networkidle0' }); await wait(400);
const asked = [];
p.on('request', (r) => { if (r.url().includes('image.tmdb.org')) asked.push(r.url()); });
ok(await p.evaluate(() => !!document.querySelector('[data-testid="flight-mode"]')), 'Up Next offers "Save posters for offline"');
await p.screenshot({ path: `${OUT}/01_button.png`, fullPage: true });
asked.length = 0;
await p.evaluate(() => document.querySelector('[data-testid="flight-mode"]').click()); await wait(1200);
const want = ['w92/sleepy.jpg', 'w185/sleepy.jpg', 'w92/awake.jpg', 'w185/awake.jpg'];
ok(want.every((w) => asked.some((u) => u.endsWith(w))), `both sizes of both posters were fetched (${asked.length} requests)`);
ok(/Saved 4 posters for offline use/.test(await p.evaluate(() => document.body.innerText)), 'a message says how many were saved');
ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll at 390px');
await p.close();
const q = await open({ shows: { 'tmdb:1': { ...SHOWS['tmdb:1'], poster: null } }, movies: [], settings: { tmdbKey: 'TESTKEY' } });
ok(await q.evaluate(() => !document.querySelector('[data-testid="flight-mode"]')), 'hidden when there is no poster to save');
await q.close();

await browser.close(); server.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log(`${checks} checks passed`);
console.log('PROBLEMS: none');
