process.env.TZ = 'Australia/Hobart';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { workPath, browserFile, APP_DIST } from '../../tests/paths.mjs';
import { launchBrowser } from './launch.mjs';
import { AUTO_YES } from './autoYes.js';

// Goals count rewatches in the year they happened: a finished rewatch round, a round finished before dates were
// kept (estimated on its end date) and several "+1" taps. Stats -> Goals card. TMDB mocked.
const PORT = 4260;
const DIST = APP_DIST; const OUT = workPath('out_goals_rewatch'); fs.mkdirSync(OUT, { recursive: true });
const fontsCss = fs.readFileSync(browserFile('fonts.css'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(DIST, p); if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(PORT, r));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const CORS = { 'access-control-allow-origin': '*' };
const FIXED = Date.parse('2026-12-01T07:00:00.000Z'); // 6pm 1 Dec 2026, Hobart
const F = '2024-05-01T10:00:00.000Z';
const mk = (name, id, watched, extra = {}) => ({ tmdbId: id, name, followed: true, poster: null, status: 'Ended', providers: [], lastSynced: '2026-11-01T00:00:00Z', runtimeMin: 50, totalEpisodes: Object.keys(watched).length, seasons: [{ n: 1, count: Object.keys(watched).length }], watched, ...extra });
const eps = (n, extra = (i) => ({})) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`1x${i + 1}`, { at: F, min: 50, n: 1, ...extra(i + 1) }]));
// 2026 viewings expected: Dark 6 (finished rewatch round, dates kept) + Old Round 4 (estimated) + Plus One 3 ("+1" x3) = 13
const STATE = () => ({ shows: {
  'tmdb:1': mk('Dark', 1, eps(8, (i) => (i <= 6 ? { n: 2 } : {})), { oldViews: Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`1x${i}`, [`2026-11-${10 + i}T09:00:00.000Z`]])), rewatchLog: [{ round: 2, started: '2026-11-10T09:00:00.000Z', finished: '2026-11-17T09:00:00.000Z', eps: 6, arch: true }] }),
  'tmdb:2': mk('Old Round', 2, eps(6, (i) => (i <= 4 ? { n: 2 } : {})), { rewatchLog: [{ round: 2, started: '2026-11-01T09:00:00.000Z', finished: '2026-11-05T09:00:00.000Z', eps: 4 }] }),
  'tmdb:3': mk('Plus One', 3, { '1x1': { at: F, min: 50, n: 4, last: '2026-11-28T09:00:00.000Z' } }, { oldViews: { '1x1': ['2026-10-05T09:00:00.000Z', '2026-10-12T09:00:00.000Z'] } }),
}, movies: [], goals: { 2026: { episodes: 100, hours: 50, at: '2026-11-01T00:00:00.000Z' } }, settings: { tmdbKey: 'TESTKEY' } });

const browser = await launchBrowser(puppeteer);
const problems = []; let checks = 0; const ok = async (n, f) => { await f(); checks++; console.log('  PASS', n); }; const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));
const until = async (page, fn, arg, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn, arg)) return true; await wait(100); } throw new Error('timed out waiting for ' + fn.toString().slice(0, 90)); };
async function open({ w = 390, h = 844 } = {}) {
  const page = await browser.newPage(); await page.emulateTimezone('Australia/Hobart'); await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push('console.error: ' + m.text()); });
  await page.evaluateOnNewDocument(AUTO_YES); // answer the app's own questions with yes
  await page.setBypassServiceWorker(true); await page.setRequestInterception(true);
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('http://localhost:')) return r.continue();
    if (u.includes('fonts.googleapis.com')) return r.respond({ status: 200, contentType: 'text/css', body: fontsCss });
    if (u.includes('image.tmdb.org')) return r.respond({ status: 200, contentType: 'image/png', body: PNG });
    const j = (b) => r.respond({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
    if (u.includes('api.themoviedb.org')) return j({ episodes: [], results: [], cast: [], crew: [] });
    return r.abort();
  });
  await page.evaluateOnNewDocument((s, fixed) => {
    if (!sessionStorage.getItem('__s')) { localStorage.setItem('watchnext-state-v1', JSON.stringify(s)); sessionStorage.setItem('__s', '1'); }
    const RealDate = Date; const start = RealDate.now(); const b = fixed;
    class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(b + (RealDate.now() - start)); else super(...a); } static now() { return b + (RealDate.now() - start); } }
    window.Date = FakeDate;
  }, STATE(), FIXED);
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0' }); await wait(400);
  return page;
}
const tab = async (p, name) => { await p.evaluate((t) => [...document.querySelectorAll('nav.tabbar button')].find((x) => x.textContent.includes(t)).click(), name); await wait(400); };
const show = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('watchnext-state-v1')).shows['tmdb:1']);
const openShow = async (p) => {
  await tab(p, 'Shows');
  await p.evaluate(() => { const a = document.querySelector('.sd-lstatus [role=tab]'); if (a) a.click(); }); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll('button.sd-ltile')].find((b) => b.textContent.includes('Dark')).click()); await wait(600);
};
const rows = (p) => p.evaluate(() => [...document.querySelectorAll('.sd-ep')].filter((r) => /^E\d/.test(r.textContent.trim())).map((r) => r.innerText.replace(/\s+/g, ' ').trim()));

const goalRows = (p) => p.evaluate(() => [...document.querySelectorAll('.a-goals .sd-goal')].map((g) => ({ id: g.dataset.goal, num: g.querySelector('.sd-goal-num').textContent.replace(/\s+/g, ' ').trim() })));

console.log('A. GOALS COUNT THE REWATCHES');
let p = await open();
await tab(p, 'Stats');
await until(p, () => !!document.querySelector('.a-goals .sd-goal'));
await ok('Episodes goal counts the 13 viewings of 2026 (6 rewatch round + 4 old round + 3 "+1"), not just first watches', async () => {
  const r = await goalRows(p); const e = r.find((x) => x.id === 'episodes'); assert.match(e.num, /^13 \/ 100/);
});
await ok('Hours goal counts them too (13 × 50 min = 11 h)', async () => { const r = await goalRows(p); assert.match(r.find((x) => x.id === 'hours').num, /^11 \/ 50/); });
await p.evaluate(() => document.querySelector('.a-goals').scrollIntoView({ block: 'start' })); await wait(200);
await p.screenshot({ path: path.join(OUT, 'goals_phone.png') });
await ok('phone: no sideways scroll', async () => { assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false); });
await p.close();

console.log(`\n${checks} checks passed`); console.log('PROBLEMS:', problems.length ? '\n' + problems.join('\n') : 'none'); await browser.close(); server.close();
if (problems.length) process.exit(1);
