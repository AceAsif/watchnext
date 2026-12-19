import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { workPath, browserFile, APP_DIST } from '../../tests/paths.mjs';
import { launchBrowser } from './launch.mjs';

// Genre filter on Shows and Movies, Year filter on Movies. Genres already saved on titles; no TMDB
// call at start; movies with no genres are looked up only on "Look up", 20 per tap, 3 at a time.
const PORT = 4292;
const DIST = APP_DIST; const OUT = workPath('out_genre');
const fontsCss = fs.readFileSync(browserFile('fonts.css'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(DIST, p); if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(PORT, r));
const CORS = { 'access-control-allow-origin': '*' };

const G = ['Drama', 'Comedy', 'Animation', 'Crime'];
const shows = {}; ['Dark', 'Bluey', 'Severance', 'Fargo', 'Unsynced'].forEach((name, i) => { shows[`tmdb:${i + 1}`] = { name, tmdbId: i + 1, followed: true, lastSynced: i === 4 ? undefined : '2026-10-01T00:00:00Z', watched: {}, totalEpisodes: 10, ...(i === 4 ? {} : { genres: [G[i % 4], 'Mystery'] }) }; });
// 30 films: the first 6 have genres saved, 24 (imports) don't. Odd TMDB ids are comedies.
const movies = Array.from({ length: 30 }, (_, i) => ({ tmdbId: 500 + i, name: `Film ${String(i + 1).padStart(2, '0')}`, status: 'watched', watchedAt: `2026-0${1 + (i % 9)}-10T20:00:00.000Z`, year: String(1990 + (i % 4) * 10), runtimeMin: 100, ...(i < 6 ? { genres: [G[i % 4]] } : {}) }));
const STATE = { shows, movies, settings: { tmdbKey: 'TESTKEY' } };

const browser = await launchBrowser(puppeteer);
const problems = []; let checks = 0; const ok = async (n, f) => { await f(); checks++; console.log('  PASS', n); }; const wait = (ms = 450) => new Promise((r) => setTimeout(r, ms));
let calls = 0; let inFlight = 0; let maxInFlight = 0;
async function open(w = 390) {
  const page = await browser.newPage(); await page.setViewport({ width: w, height: 844, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push('console.error: ' + m.text()); });
  await page.setBypassServiceWorker(true); await page.setRequestInterception(true);
  page.on('request', async (r) => {
    const u = r.url();
    if (u.startsWith(`http://localhost:${PORT}`)) return r.continue();
    if (u.includes('fonts.googleapis.com')) return r.respond({ status: 200, contentType: 'text/css', body: fontsCss });
    const m = u.match(/api\.themoviedb\.org\/3\/movie\/(\d+)\?/);
    if (m) { calls++; inFlight++; maxInFlight = Math.max(maxInFlight, inFlight); await wait(80); inFlight--; return r.respond({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ id: +m[1], genres: [{ id: 1, name: +m[1] % 2 ? 'Comedy' : 'Drama' }] }) }); }
    if (u.includes('api.themoviedb.org')) return r.respond({ status: 200, headers: CORS, contentType: 'application/json', body: '{"results":[]}' });
    return r.abort();
  });
  await page.evaluateOnNewDocument((s) => { if (!sessionStorage.getItem('__seeded')) { localStorage.setItem('watchnext-state-v1', JSON.stringify(s)); sessionStorage.setItem('__seeded', '1'); } }, STATE);
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0' }); await wait(500);
  return page;
}
const tab = async (p, l) => { await p.evaluate((l) => [...document.querySelectorAll('nav button')].find((x) => x.textContent.trim() === l).click(), l); await wait(700); };
const chip = async (p, label) => { await p.evaluate((l) => [...document.querySelectorAll('.sd-chipbtn')].find((x) => x.textContent.trim().startsWith(l)).click(), label); await wait(); };
const pick = async (p, label) => { await p.evaluate((l) => [...document.querySelectorAll('[role=option]')].find((x) => (x.querySelector('.lab, .ell, span') || {}).textContent === l).click(), label); await wait(); await p.keyboard.press('Escape'); await wait(); };
const opts = (p) => p.evaluate(() => [...document.querySelectorAll('[role=option]')].map((x) => x.textContent.trim()));
const tiles = (p) => p.evaluate(() => [...document.querySelectorAll('.sd-lgrid > *')].map((x) => x.innerText.split('\n').find((l) => /^(Film|Dark|Bluey|Severance|Fargo|Unsynced)/.test(l))));
const missing = (p) => p.evaluate(() => (document.querySelector('[data-testid=genre-missing]') || { innerText: '' }).innerText);

let p = await open();
await ok('opening the app asks TMDB for nothing', async () => assert.equal(calls, 0));
await tab(p, 'Shows'); await chip(p, 'Genre');
await ok('Shows → Genre lists saved genres with counts, most first, and says how many shows have none yet', async () => {
  assert.deepEqual(await opts(p), ['All genres5', 'Mystery4', 'Animation1', 'Comedy1', 'Crime1', 'Drama1']);
  assert.match(await p.evaluate(() => document.body.innerText), /1 show has no genres yet: they get them at the next sync/);
});
await pick(p, 'Mystery');
await ok('picking Mystery shows the 4 synced shows, not the unsynced one; the chip says Mystery', async () => {
  assert.deepEqual((await tiles(p)).sort(), ['Bluey', 'Dark', 'Fargo', 'Severance']);
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('.sd-chipbtn.active')].some((x) => x.textContent.trim().startsWith('Mystery'))));
});
await ok('phone: no sideways scroll with the extra chip', async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)));
await p.screenshot({ path: `${OUT}/01_shows_mystery.png` });
await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Clear').click()); await wait();
await ok('Clear brings every show back', async () => assert.equal((await tiles(p)).length, 5));

await tab(p, 'Movies'); await chip(p, 'Genre');
await ok('Movies → Genre lists the genres saved on films', async () => assert.deepEqual(await opts(p), ['All genres30', 'Comedy2', 'Drama2', 'Animation1', 'Crime1']));
await pick(p, 'Comedy');
await ok('Comedy: the 2 films with Comedy saved, and a line about the 24 with no genres', async () => {
  assert.deepEqual(await tiles(p), ['Film 06', 'Film 02']);
  assert.match(await missing(p), /24 movies have no genres saved yet[\s\S]*Look up 20/);
  assert.equal(calls, 0, 'still no TMDB call');
});
await p.evaluate(() => document.querySelector('[data-testid=genre-missing] button').click()); await wait(2500);
await ok('Look up fetches 20 films, never more than 3 at once, and the new comedies appear', async () => {
  assert.equal(calls, 20); assert.ok(maxInFlight <= 3, 'max at once ' + maxInFlight);
  assert.equal((await tiles(p)).length, 12); // 2 + 10 odd ids among the 20 looked up
  assert.match(await missing(p), /4 movies have no genres saved yet[\s\S]*Look up 4/);
});
await ok('looked-up genres are saved on every viewing of the film', async () => {
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('watchnext-state-v1')).movies.filter((m) => Array.isArray(m.genres)).length);
  assert.equal(saved, 26);
});
await chip(p, 'Year');
let n2020 = 0;
await ok('Year lists release years of the films the genre leaves, newest first, counts adding up', async () => {
  const o = await opts(p); assert.equal(o[0], 'All years12');
  const ys = o.slice(1).map((x) => [x.slice(0, 4), +x.slice(4)]);
  assert.deepEqual(ys.map((y) => y[0]), ['2020', '2000']); // comedies here are odd ids: released 2000 or 2020
  assert.equal(ys.reduce((t, y) => t + y[1], 0), 12); n2020 = ys[0][1];
});
await pick(p, '2020');
await ok('Comedy + 2020 together: exactly the count the Year option said', async () => { assert.equal((await tiles(p)).length, n2020); assert.match(await p.evaluate(() => document.body.innerText), new RegExp(`${n2020} of 30 movies`, 'i')); });
await p.screenshot({ path: `${OUT}/02_movies_comedy_2020.png` });
await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Clear').click()); await wait();
await ok('Clear resets name, genre and year', async () => { assert.equal((await tiles(p)).length, 30); assert.ok(!(await p.evaluate(() => document.querySelector('.sd-chipbtn.active')))); });
await p.close();

p = await open(1280); await tab(p, 'Movies');
await ok('desktop: Genre and Year chips sit in the toolbar row, no sideways scroll', async () => {
  const r = await p.evaluate(() => [...document.querySelectorAll('.sd-chipbtn')].map((x) => Math.round(x.getBoundingClientRect().top)));
  assert.equal(new Set(r).size, 1); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
await p.screenshot({ path: `${OUT}/03_movies_desktop.png` });
await p.close();

await browser.close(); server.close();
console.log(`\n${checks} checks passed`);
console.log(`PROBLEMS: ${problems.length ? problems.join(' | ') : 'none'}`);
process.exit(problems.length ? 1 : 0);
