// Opening a show page refreshes the saved TMDB status / episode count (mock TMDB): a show saved as
// "Returning Series" that TMDB now calls Ended gets the "You finished" button by itself; a show
// whose details did not change is not written again.
//   node shot/browser/tmdb_refresh.mjs
process.env.TZ = 'Australia/Hobart';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { workPath, browserFile, APP_DIST } from '../../tests/paths.mjs';
import { launchBrowser } from './launch.mjs';
const DIST = APP_DIST; const OUT = workPath('out_tmdb_refresh'); fs.mkdirSync(OUT, { recursive: true });
const fontsCss = fs.readFileSync(browserFile('fonts.css'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(DIST, p); if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(4232, r));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const W = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`1x${i + 1}`, { at: `2026-12-${String(10 + i).padStart(2, '0')}T10:00:00.000Z`, min: 30, n: 1 }]));
const base = { followed: true, poster: '/p.jpg', backdrop: null, genres: ['Comedy'], seasons: [{ n: 1, count: 3, air: null }], runtimeMin: 30, lastAir: null, nextAir: null, lastSynced: '2026-10-01T00:00:00.000Z', totalEpisodes: 3, watched: W(3) };
const STATE = { movies: [], goals: {}, hidden: {}, settings: { tmdbKey: 'TESTKEY' }, shows: {
  'tmdb:9': { ...base, tmdbId: 9, name: 'Now Ended', status: 'Returning Series' },
  'tmdb:10': { ...base, tmdbId: 10, name: 'Same As Before', status: 'Returning Series' },
} };
// What TMDB says today: show 9 has ended; show 10 is unchanged.
const TMDB = (id, status) => ({ id, name: id === 9 ? 'Now Ended' : 'Same As Before', status, poster_path: '/p.jpg', backdrop_path: null, number_of_episodes: 3, genres: [{ name: 'Comedy' }], seasons: [{ season_number: 1, episode_count: 3 }], episode_run_time: [30], last_episode_to_air: null, next_episode_to_air: null, overview: 'About it.', aggregate_credits: { cast: [], crew: [] } });

const browser = await launchBrowser(puppeteer);
const problems = []; let checks = 0; const ok = async (n, f) => { await f(); checks++; console.log('  PASS', n); }; const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage(); await page.emulateTimezone('Australia/Hobart'); await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push('console.error: ' + m.text()); });
await page.setBypassServiceWorker(true); await page.setRequestInterception(true);
page.on('request', (r) => {
  const u = r.url();
  if (u.startsWith('http://localhost:')) return r.continue();
  if (u.includes('fonts.googleapis.com')) return r.respond({ status: 200, contentType: 'text/css', body: fontsCss });
  if (u.includes('image.tmdb.org')) return r.respond({ status: 200, contentType: 'image/png', body: PNG });
  if (!u.includes('api.themoviedb.org')) return r.abort();
  const p = new URL(u).pathname.replace('/3/', ''); const m = /^tv\/(9|10)$/.exec(p);
  const body = m ? TMDB(+m[1], m[1] === '9' ? 'Ended' : 'Returning Series') : { results: [], episodes: [] };
  return r.respond({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(body) });
});
await page.evaluateOnNewDocument((s) => { if (!sessionStorage.getItem('__s')) { localStorage.setItem('watchnext-state-v1', JSON.stringify(s)); sessionStorage.setItem('__s', '1'); } }, STATE);
await page.goto('http://localhost:4232/', { waitUntil: 'networkidle0' }); await wait(300);
const saved = (id) => page.evaluate((k) => JSON.parse(localStorage.getItem('watchnext-state-v1')).shows[k], id);
const openShow = async (name) => {
  await page.evaluate(() => [...document.querySelectorAll('nav.tabbar button')].find((x) => x.textContent.includes('Shows')).click()); await wait(300);
  await page.evaluate((n) => [...document.querySelectorAll('button.sd-ltile')].find((b) => b.textContent.includes(n)).click(), name); await wait(900);
};
const hasBtn = () => page.evaluate(() => !!document.querySelector('[data-testid=finish-card-btn]'));

await openShow('Now Ended');
await ok('saved as "Returning Series", TMDB now says Ended: the page saves Ended and the "You finished" button appears by itself', async () => {
  assert.equal((await saved('tmdb:9')).status, 'Ended');
  assert.equal(await hasBtn(), true);
});
await page.screenshot({ path: `${OUT}/now_ended_phone.png` });
await openShow('Same As Before');
await ok('nothing changed on TMDB: the show is not written again (lastSynced untouched), no button', async () => {
  const s = await saved('tmdb:10');
  assert.equal(s.status, 'Returning Series'); assert.equal(s.lastSynced, '2026-10-01T00:00:00.000Z');
  assert.equal(await hasBtn(), false);
});

console.log(`\n${checks} checks passed`); console.log('PROBLEMS:', problems.length ? '\n' + problems.join('\n') : 'none');
await browser.close(); server.close();
if (problems.length) process.exit(1);
