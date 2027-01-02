// App icon badge: Up Next sets the icon to the number of episodes airing today.
// Date pinned to 2 Jan 2027, 09:00 Hobart.
//   node shot/browser/icon_badge.mjs   (after node shot/build-test-dists.mjs)
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { workPath, browserFile, APP_DIST } from '../../tests/paths.mjs';
import { launchBrowser } from './launch.mjs';

const PORT = 4306;
const DIST = APP_DIST;
const OUT = workPath('out-icon-badge');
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

// Fake Badging API (headless Chrome has none): record what the app asks the icon to show,
// then leave Up Next and come back so it sets the badge again.
async function badgeAfterUpNext(shows) {
  const p = await open({ shows, movies: [], settings: { tmdbKey: 'TESTKEY' } });
  await p.evaluate(() => { window.__badge = []; navigator.setAppBadge = (n) => { window.__badge.push(n); return Promise.resolve(); }; navigator.clearAppBadge = () => { window.__badge.push(0); return Promise.resolve(); }; });
  await p.evaluate(() => [...document.querySelectorAll('nav.tabbar button')].find((b) => /Shows/.test(b.textContent)).click()); await wait(300);
  await p.evaluate(() => [...document.querySelectorAll('nav.tabbar button')].find((b) => /Up Next/.test(b.textContent)).click()); await wait(500);
  const b = await p.evaluate(() => window.__badge);
  await p.close();
  return b.at(-1);
}
const airing = { ...SHOWS, 'tmdb:1': { ...SHOWS['tmdb:1'], nextAir: { season: 1, episode: 4, date: '2027-01-02', name: 'Today ep' } } };
ok((await badgeAfterUpNext(airing)) === 1, 'Up Next sets the icon badge to 1 (one episode airs today)');
ok((await badgeAfterUpNext(SHOWS)) === 0, 'nothing airs today: the badge is cleared');

await browser.close(); server.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log(`${checks} checks passed`);
console.log('PROBLEMS: none');
