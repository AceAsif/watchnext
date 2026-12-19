# WatchNext test harness

The tests live in the repo and now run on any computer (Windows, macOS, Linux) with Node 20+.
All paths are worked out from the repo folder (`tests/paths.mjs`), so nothing depends on where you cloned it.
They are **not** part of the deploy: GitHub Actions only runs `npm run build`.

## Layout

| Folder | What it is |
|---|---|
| `tests/unit/*.test.mjs` | 83 plain-Node unit suites (~1,146 tests, Dec 2026). They import `src/...` directly. |
| `tests/paths.mjs`, `tests/run-unit.mjs` | shared path helpers; runs every unit suite |
| `shot/browser/*.mjs`, `fakecloud.js`, `fonts.css`, `launch.mjs` | 61 runnable headless-Chrome suites (puppeteer) + helpers |
| `shot/build-test-dists.mjs`, `shot/run-browser.mjs`, `shot/package.json` | builds the app for the tests, runs the browser suites, browser-test dependency |
| `.harness-work/` | scratch output (test builds, screenshots). Git-ignored; safe to delete. |
| `docs/` | handover + sample screenshots |

## Run the unit tests (nothing extra to install)
```
npm install              # once, in the repo root
npm run test:unit        # all 83 suites
node tests/run-unit.mjs goals wipe      # only suites whose name contains these words
node tests/unit/goals.test.mjs          # one suite directly
```

## Run the browser tests
```
npm install              # root, once
cd shot && npm install && cd ..    # once: installs puppeteer-core (no browser download)
npm run test:browser:build         # builds .harness-work/dist and .harness-work/dist-fake
npm run test:browser               # all runnable suites (about 10 minutes)
node shot/run-browser.mjs goals    # only suites matching a word
node shot/browser/goals.mjs        # one suite directly (build first)
```
- **Browser used:** `launch.mjs` uses `CHROME_PATH` if set, otherwise Chrome or Edge in its normal install location.
  If it can't find one, set it, e.g. PowerShell: `$env:CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"`.
- **CORS:** `launch.mjs` starts a normal Chrome/Edge with `--disable-web-security`, because some suites mock TMDB/OMDb replies without an `Access-Control-Allow-Origin` header and a normal Chrome blocks them (20 suites failed on Windows without it, Dec 2026). Test browser only; the app is not affected.
- **No `.env` needed.** The build script passes placeholder Firebase values as environment variables, so it never
  touches or needs your real `.env`. Re-run `test:browser:build` after changing anything in `src/`.
- The suites pin the date to 2026-10-01T22:00Z and the timezone to Australia/Hobart, stub Google Fonts, mock TMDB
  and bypass the service worker. Ports 4179-4191 must be free.
- `wipe_resume.mjs` uses the second build (`dist-fake`, with `fakecloud.js` standing in for Firebase); the build script makes it.

## Last known results (all passing)
Unit: library 19 · settings 11 · upnext 24 · stats 25 · backup 14 · notes 16 · logic 44 · anime 34 ·
settings_render 14 · yearimage 29 · dropped_csv 28 · wipe 29 · resume_db 10 · rewatch 14 · notes_search 19 ·
month_recap 14 · finish_card 21 · watchdates 22 · backup_nudge 14 · services 16 · providers_db 7 ·
tonight 23 · movie_genres_db 6 · movie_night 24 · goals 22 · goals_db 14 · wipe_tomb_db 11 · taste 32 · taste2 18 ·
hidden 13 · cloud_hidden 6 (runs the real cloudEngine.js on the in-memory Firestore in `tests/unit/fakes/`).

Browser: settings 47 · desktop 56 · notes 35 · restore 24 · anime 35 · yearimage 25 · dropped_csv 27 ·
rewatch 8 · recaps 20 · watchdates 21 · notes_search 22 · backup_nudge 21 · services 34 · tonight 28 ·
movie_night 41 · goals 25 · wipe_resume 33 · discover 34.

## Every suite runs on its own
- `library.mjs`, `upnext.mjs` and `showpage.mjs` used to compare against an old build and design
  mock-ups that are not in the harness. Since 26 Oct 2026 they check the current UI against
  expectations worked out from their own seeded data, like the other suites (`launch.mjs` is a helper).

## Rules
- Tests assert the CURRENT UI. When a screen is changed on purpose, update the matching suite
  (e.g. `settings.mjs` lists the Settings cards in order and was updated for My services / Export for Power BI).
- Derive expectations from the seeded data in the test, not from the app's own code.
- After a new feature, run every suite, not only the new one.
