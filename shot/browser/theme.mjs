import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { workPath, browserFile, APP_DIST } from '../../tests/paths.mjs';
import { launchBrowser } from './launch.mjs';

// Settings → Appearance: Dark by default; Light and "Match my device" change the page colours,
// are kept after a reload (set before the first paint), and Match follows the device.
const PORT = 4291;
const DIST = APP_DIST; const OUT = workPath('out_theme');
const fontsCss = fs.readFileSync(browserFile('fonts.css'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(DIST, p); if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(PORT, r));
const STATE = { shows: { 'tmdb:1': { tmdbId: 1, name: 'Suits', followed: true, runtimeMin: 45, totalEpisodes: 3, seasons: [{ n: 1, count: 3 }], lastSynced: '2026-10-21T00:00:00Z', watched: { '1x1': { at: '2026-10-01T10:00:00.000Z', min: 45 } } } }, movies: [], settings: { tmdbKey: '' } };

const browser = await launchBrowser(puppeteer);
const problems = []; let checks = 0; const ok = async (n, f) => { await f(); checks++; console.log('  PASS', n); }; const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
async function open({ w = 390, prefers = 'dark', theme } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width: w, height: 844, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: prefers }]);
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push('console.error: ' + m.text()); });
  await page.setBypassServiceWorker(true); await page.setRequestInterception(true);
  page.on('request', (r) => { const u = r.url(); if (u.startsWith(`http://localhost:${PORT}`)) return r.continue(); if (u.includes('fonts.googleapis.com')) return r.respond({ status: 200, contentType: 'text/css', body: fontsCss }); return r.abort(); });
  await page.evaluateOnNewDocument((s, th) => { if (!sessionStorage.getItem('__seeded')) { localStorage.setItem('watchnext-state-v1', JSON.stringify(s)); if (th) localStorage.setItem('watchnext-theme-v1', th); sessionStorage.setItem('__seeded', '1'); } }, STATE, theme || null);
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0' }); await wait(500);
  return page;
}
const look = (p) => p.evaluate(() => ({ theme: document.documentElement.dataset.theme || 'dark', bg: getComputedStyle(document.body).backgroundColor, bar: document.querySelector('meta[name=theme-color]').content, saved: localStorage.getItem('watchnext-theme-v1') }));
const toSettings = (p) => p.evaluate(() => [...document.querySelectorAll('nav button, nav a')].find((b) => b.textContent.trim() === 'Settings').click());
const choose = async (p, v) => { await p.select('[data-testid=theme-select]', v); await wait(300); };
const DARK_BG = 'rgb(13, 16, 21)', LIGHT_BG = 'rgb(244, 246, 249)';

let p = await open();
await ok('default is Dark: dark page, dark browser bar, nothing saved', async () => { const l = await look(p); assert.equal(l.theme, 'dark'); assert.equal(l.bg, DARK_BG); assert.equal(l.bar, '#0d1015'); assert.equal(l.saved, null); });
await toSettings(p); await wait(600);
await ok('Settings has an Appearance card with Dark / Light / Match my device, Dark chosen', async () => {
  const o = await p.evaluate(() => { const s = document.querySelector('[data-testid=theme-select]'); return { v: s.value, opts: [...s.options].map((x) => x.textContent) }; });
  assert.equal(o.v, 'dark'); assert.deepEqual(o.opts, ['Dark', 'Light', 'Match my device']);
});
await choose(p, 'light');
await ok('choosing Light turns the page light at once and saves it on this device', async () => { const l = await look(p); assert.equal(l.theme, 'light'); assert.equal(l.bg, LIGHT_BG); assert.equal(l.bar, '#f4f6f9'); assert.equal(l.saved, 'light'); });
await ok('light: no sideways scroll on the phone', async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)));
await p.screenshot({ path: `${OUT}/01_settings_light.png` });
await p.reload({ waitUntil: 'domcontentloaded' });
await ok('after a reload the page is light from the first paint (set in index.html)', async () => { assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'light'); });
await wait(500);
await toSettings(p); await wait(600); // the app opens on Up Next after a reload
await choose(p, 'system');
await ok('Match my device on a dark device: dark, and the choice is saved', async () => { const l = await look(p); assert.equal(l.theme, 'dark'); assert.equal(l.saved, 'system'); });
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]); await wait(300);
await ok('…and it turns light by itself when the device switches to light', async () => { const l = await look(p); assert.equal(l.theme, 'light'); assert.equal(l.bg, LIGHT_BG); });
await choose(p, 'dark');
await ok('back to Dark: dark page, and the saved value is removed (same as never set)', async () => { const l = await look(p); assert.equal(l.theme, 'dark'); assert.equal(l.bg, DARK_BG); assert.equal(l.saved, null); });
await p.close();

p = await open({ prefers: 'light', theme: 'system', w: 1280 });
await ok('a device that prefers light with Match my device opens light straight away (desktop)', async () => { const l = await look(p); assert.equal(l.theme, 'light'); assert.equal(l.bar, '#f4f6f9'); });
await p.screenshot({ path: `${OUT}/02_upnext_light_desktop.png` });
await p.close();

await browser.close(); server.close();
console.log(`\n${checks} checks passed`);
console.log(`PROBLEMS: ${problems.length ? problems.join(' | ') : 'none'}`);
process.exit(problems.length ? 1 : 0);
