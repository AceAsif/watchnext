// Discover → Topics in a real browser against a mock TMDB: nothing is asked until a topic is
// tapped; the request (keywords, vote floor, Documentaries only, On my services); Shows / Movies /
// Both; hidden titles left out; the read-before-adding sheet and + Watchlist; phone and desktop.
//   node shot/browser/topics.mjs
process.env.TZ = 'Australia/Hobart';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { workPath, browserFile, APP_DIST } from '../../tests/paths.mjs';
import { launchBrowser } from './launch.mjs';
const DIST = APP_DIST; const OUT = workPath('out_topics'); fs.mkdirSync(OUT, { recursive: true });
const fontsCss = fs.readFileSync(browserFile('fonts.css'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(DIST, p); if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(4231, r));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const FINANCE = '177493|187243|5636|165193|6126|184116|230932';
const TV = [{ id: 1, name: 'Billions', poster_path: '/1.jpg', first_air_date: '2016-01-17' }, { id: 2, name: 'Hidden Show', poster_path: '/2.jpg', first_air_date: '2019-01-01' }, { id: 3, name: 'Industry', poster_path: '/3.jpg', first_air_date: '2020-11-09' }];
const MV = [{ id: 10, title: 'Margin Call', poster_path: '/10.jpg', release_date: '2011-10-20' }, { id: 11, title: 'The Big Short', poster_path: '/11.jpg', release_date: '2015-12-11' }];
const STATE = { shows: {}, movies: [], goals: {}, settings: { tmdbKey: 'TESTKEY' }, hidden: { 'tv:2': { on: true, at: '2026-10-01T00:00:00.000Z', name: 'Hidden Show' } } };

const browser = await launchBrowser(puppeteer);
const problems = []; let checks = 0; const ok = async (n, f) => { await f(); checks++; console.log('  PASS', n); }; const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));
async function open({ services = ['netflix'], w = 390, h = 844 } = {}) {
  const page = await browser.newPage(); await page.emulateTimezone('Australia/Hobart'); await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  const log = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push('console.error: ' + m.text()); });
  await page.setBypassServiceWorker(true); await page.setRequestInterception(true);
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('http://localhost:')) return r.continue();
    if (u.includes('fonts.googleapis.com')) return r.respond({ status: 200, contentType: 'text/css', body: fontsCss });
    if (u.includes('image.tmdb.org')) return r.respond({ status: 200, contentType: 'image/png', body: PNG });
    if (!u.includes('api.themoviedb.org')) return r.abort();
    const url = new URL(u); const p = url.pathname.replace('/3/', ''); const q = Object.fromEntries(url.searchParams); delete q.api_key;
    const json = (b) => r.respond({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(b) });
    let m;
    if ((m = /^discover\/(tv|movie)$/.exec(p))) { log.push({ kind: m[1], q }); return json({ results: m[1] === 'tv' ? TV : MV }); }
    if (p === 'watch/providers/movie') return json({ results: [{ provider_id: 8, provider_name: 'Netflix' }, { provider_id: 21, provider_name: 'Stan' }] });
    if ((m = /^movie\/(\d+)$/.exec(p))) { const x = MV.find((v) => v.id === +m[1]) || {}; return json({ ...x, id: +m[1], overview: 'About money.', genres: [{ id: 18, name: 'Drama' }], runtime: 107, credits: { cast: [], crew: [] } }); }
    return json({ results: [] });
  });
  await page.evaluateOnNewDocument((s, svc) => {
    if (!sessionStorage.getItem('__s')) {
      localStorage.setItem('watchnext-state-v1', JSON.stringify(s)); localStorage.setItem('watchnext-services-v1', JSON.stringify({ mine: svc, showsOnly: false, watchlistOnly: false })); sessionStorage.setItem('__s', '1');
    }
  }, STATE, services);
  await page.goto('http://localhost:4231/', { waitUntil: 'networkidle0' }); await wait(300);
  await page.evaluate(() => [...document.querySelectorAll('nav.tabbar button')].find((x) => x.textContent.includes('Watchlist')).click()); await wait(300);
  await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((x) => x.textContent.startsWith('Discover')).click()); await wait(400);
  return { page, log };
}
const chip = (p, label) => p.evaluate((t) => [...document.querySelectorAll('[data-testid=topics] button')].find((b) => b.textContent.trim() === t).click(), label);
const lists = (p) => p.evaluate(() => [...document.querySelectorAll('[data-testid=topics] .sd-disc-row')].map((r) => [r.dataset.kind, [...r.querySelectorAll('.sd-tilebtn-name')].map((x) => x.textContent)]));
const settle = () => wait(600);

console.log('1. phone, services set');
let { page: p, log } = await open();
await ok('the Topics row shows Finance and Geopolitics, and opening Discover asks TMDB nothing for topics', async () => {
  const chips = await p.evaluate(() => [...document.querySelectorAll('[data-testid=topics] button')].map((b) => b.textContent.trim()));
  assert.deepEqual(chips, ['Finance', 'Geopolitics']);
  assert.equal(log.length, 0);
});
await chip(p, 'Finance'); await settle();
await ok('Finance: one request per kind, keywords OR-ed, 20-vote floor, your services (Netflix = 8) in AU', async () => {
  assert.deepEqual(log.map((x) => x.kind), ['tv', 'movie']);
  for (const { q } of log) {
    assert.equal(q.with_keywords, FINANCE); assert.equal(q['vote_count.gte'], '20'); assert.equal(q.sort_by, 'popularity.desc');
    assert.deepEqual([q.with_watch_providers, q.watch_region, q.with_watch_monetization_types], ['8', 'AU', 'flatrate']);
    assert.equal(q.with_genres, undefined);
  }
});
await ok('Both: a Shows list and a Movies list; the title you hid ("Not interested") is left out', async () => {
  assert.deepEqual(await lists(p), [['tv', ['Billions', 'Industry']], ['movie', ['Margin Call', 'The Big Short']]]);
});
await p.screenshot({ path: `${OUT}/topics_phone.png`, fullPage: true });
await ok('no sideways scroll on the phone', async () => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false));
log.length = 0; await chip(p, 'Movies'); await settle();
await ok('Movies: only movies are asked for and shown', async () => { assert.deepEqual(log.map((x) => x.kind), ['movie']); assert.deepEqual((await lists(p)).map(([k]) => k), ['movie']); });
log.length = 0; await chip(p, 'Documentaries only'); await settle();
await ok('Documentaries only adds genre 99', async () => assert.equal(log[0].q.with_genres, '99'));
log.length = 0; await chip(p, 'On my services'); await settle();
await ok('On my services off: no provider filter', async () => assert.equal(log[0].q.with_watch_providers, undefined));
await p.evaluate(() => document.querySelector('[data-testid=topics] [aria-label="About Margin Call"]').click());
await p.waitForSelector('[data-testid=topic-info]', { timeout: 8000 }); await wait(400);
await p.screenshot({ path: `${OUT}/topic_sheet_phone.png` });
await p.evaluate(() => [...document.querySelectorAll('.sd-sheet button')].find((b) => b.textContent.includes('Watchlist')).click()); await wait(800);
await ok('tap a title: the read-before-adding sheet; + Watchlist adds it as planned and it leaves the topic list', async () => {
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('watchnext-state-v1')));
  assert.ok(st.movies.some((m) => m.tmdbId === 10 && m.status === 'planned'), JSON.stringify(st.movies));
  assert.deepEqual(await lists(p), [['movie', ['The Big Short']]]);
});
await chip(p, 'Finance'); await wait(200);
await ok('tapping the chosen topic again closes it', async () => assert.deepEqual(await lists(p), []));
await p.close();

console.log('2. no services set');
({ page: p, log } = await open({ services: [] }));
await chip(p, 'Geopolitics'); await settle();
await ok('no services: the "On my services" chip is hidden and no provider filter is sent', async () => {
  const chips = await p.evaluate(() => [...document.querySelectorAll('[data-testid=topics] button')].map((b) => b.textContent.trim()));
  assert.ok(!chips.includes('On my services')); assert.equal(log[0].q.with_watch_providers, undefined);
  assert.equal(log[0].q.with_keywords, '214608|222998|188712|4529|2106|5265');
});
await p.close();

console.log('3. desktop');
({ page: p, log } = await open({ w: 1280, h: 900 }));
await chip(p, 'Finance'); await settle();
await p.screenshot({ path: `${OUT}/topics_desktop.png` });
await ok('desktop: lists render, no sideways scroll', async () => { assert.equal((await lists(p)).length, 2); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false); });
await p.close();

console.log(`\n${checks} checks passed`); console.log('PROBLEMS:', problems.length ? '\n' + problems.join('\n') : 'none');
await browser.close(); server.close();
if (problems.length) process.exit(1);
