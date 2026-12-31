// "On this day" card on Up Next: shows earlier years' watches on today's local date, opens the
// show on tap, and is hidden when there is nothing. Date pinned to 1 Jan 2027, 09:00 Hobart.
//   node shot/browser/on_this_day.mjs   (after node shot/build-test-dists.mjs)
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { workPath, browserFile, APP_DIST } from '../../tests/paths.mjs';
import { launchBrowser } from './launch.mjs';

const DIST = APP_DIST;
const OUT = workPath('out-otd');
fs.mkdirSync(OUT, { recursive: true });
const fontsCss = fs.readFileSync(browserFile('fonts.css'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(DIST, p);
  if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(4176, r));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const FIXED_ISO = '2026-12-31T22:00:00.000Z';   // Fri 1 Jan 2027, 09:00 Hobart

const base = { followed: true, poster: null, status: 'Returning Series', providers: [], lastSynced: '2026-12-01T00:00:00Z', runtimeMin: 40, genres: [], seasons: [{ n: 9, count: 10 }], totalEpisodes: 10 };
const SHOWS = {
  'tmdb:3': { ...base, name: 'Suits', tmdbId: 3, watched: {
    '9x7': { at: '2025-01-01T10:00:00.000Z', min: 40, n: 1 }, '9x8': { at: '2025-01-01T11:00:00.000Z', min: 40, n: 1 } } },
};
const MOVIES = [{ tmdbId: 9, name: 'Dune', status: 'watched', watchedAt: '2024-01-01T09:00:00.000Z', runtimeMin: 155 }];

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
    if (u.startsWith('http://localhost:4176')) return r.continue();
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
  await page.goto('http://localhost:4176/', { waitUntil: 'networkidle0' });
  await wait(600);
  return page;
}
const card = (p) => p.evaluate(() => { const s = document.querySelector('.sd-otd'); return s ? s.innerText : null; });

// 1. The card with a show and a film, newest first.
let p = await open({ shows: SHOWS, movies: MOVIES, settings: { tmdbKey: 'TESTKEY' } });
const t = await card(p);
ok(t && /on this day/i.test(t), 'card shown');
ok(t.indexOf('Suits') < t.indexOf('Dune'), 'newest year first');
ok(/2 years ago/.test(t) && /S09·E07, S09·E08/.test(t) && /3 years ago/.test(t), 'rows: years and episodes');
ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll at 390px');
await p.screenshot({ path: `${OUT}/01_on_this_day.png` });
// 2. Tapping the show row opens the show page.
await p.evaluate(() => [...document.querySelectorAll('.sd-otd-row')].find((b) => b.innerText.includes('Suits')).click());
await wait(600);
ok(await p.evaluate(() => !document.querySelector('.sd-otd') && /Suits/.test(document.body.innerText)), 'show page opened');
await p.close();
// 3. Nothing on this date: no card.
p = await open({ shows: { 'tmdb:3': { ...SHOWS['tmdb:3'], watched: { '9x7': { at: '2025-03-01T10:00:00.000Z', min: 40, n: 1 } } } }, movies: [], settings: { tmdbKey: 'TESTKEY' } });
ok((await card(p)) === null, 'card hidden when nothing');
await p.close();

await browser.close(); server.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log(`${checks} checks passed`);
console.log('PROBLEMS: none');
