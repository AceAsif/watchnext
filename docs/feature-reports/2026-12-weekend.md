# WatchNext weekend work, 19–20 Dec 2026

Assalamualaikum Boss. This is the summary of the weekend work. **Nothing is merged.** Every change is on its own branch with its own Pull Request (PR). Nothing was pushed to `main`, so the live site has not changed.

## The PRs

| # | Branch | What it does | Risk | Touches the app? |
|---|---|---|---|---|
| [#4](https://github.com/AceAsif/watchnext/pull/4) | `feature/windows-test-fixes` | Unit and browser tests run on Windows: path fix, CORS flag for the test Chrome, your `.env` keys kept out of test builds | Very low | No (tests only) |
| [#9](https://github.com/AceAsif/watchnext/pull/9) | `feature/library-test-autofollow` | `library` browser test updated after auto-follow (23 Nov) | None | No (test only) |
| [#8](https://github.com/AceAsif/watchnext/pull/8) | `feature/help-recent-features` | Help & FAQ lines for auto-follow, previews in "＋ Add", rewatches in Goals | None | Text only |
| [#10](https://github.com/AceAsif/watchnext/pull/10) | `feature/stats-desktop-balance` | Stats on the computer: Goals under All time (phone unchanged) | Very low | Layout only |
| [#7](https://github.com/AceAsif/watchnext/pull/7) | `feature/storage-full-warning` | Red message, once, if the library cannot be saved (storage full) | Very low | Yes |
| [#5](https://github.com/AceAsif/watchnext/pull/5) | `feature/sync-wait-for-pull` | **Tick-twice bug, limit 3:** no upload before the first download at app start; a failed download is retried every 30 s | Low–medium (sync) | Yes |
| [#6](https://github.com/AceAsif/watchnext/pull/6) | `feature/sync-upload-changed` | **Limit 4:** at app start upload only shows that changed (0 instead of ~260 writes) | Medium-low (sync) | Yes |
| [#12](https://github.com/AceAsif/watchnext/pull/12) | `feature/light-theme` | **Light mode:** Settings → Appearance (Dark / Light / Match my device), per device, all pages and sheets, contrast checked | Low | Yes |
| [#13](https://github.com/AceAsif/watchnext/pull/13) | `feature/genre-filter` | **Genre filter** on Shows and Movies, **Year** on Movies; missing movie genres looked up only on tap (20 at a time) | Low | Yes |
| [#11](https://github.com/AceAsif/watchnext/pull/11) | `docs/weekend-report` | This report | None | No |

Each PR description has: what it does, files changed, what I tested, risks, and a numbered test guide for phone and computer.

## Merge order (recommended)

Merge from the top of the table down. Each merge to `main` redeploys the site, so you can test the live site after each one.

1. **#4** first. The other PRs' browser tests need it on Windows.
2. **#9**, then **#8**, then **#10**, then **#7**. Small and safe.
3. **#5**, then use the app on phone and computer for a day if you can (test guide in the PR).
4. **#6**. It touches the same function as #5 (different lines).
5. **#12** (light mode), then **#13** (genre filter). These are the two features you asked for on 19 Dec. Each is independent of the sync PRs.
6. This report PR (#11) any time.

## Conflicts between the PRs

**None.** I merged all 9 code branches together on my computer (a local branch, never pushed) in the order above: no conflicts at all.

On the combined code:
- Unit tests: **88/88 suites, 1,172 tests**, all pass.
- Browser tests: **63/63 suites, 1,322 checks**, all pass.
- `npm run build` passes.

Notes:
- #5 and #6 both change `src/store/cloudEngine.js`, in different places. Git merges them by itself.
- #12 and #13 both change `ui.css` and `helpContent.js`; #8 also changes `helpContent.js`; #9 and #13 both change `shot/browser/library.mjs`. All in different places: no conflicts.
- Until #4 is merged, the `app_dialogs` unit test fails on Windows on every other branch (it also fails on `main`). That is expected.

## Test counts

| | Before (main, this computer) | After (all PRs together) |
|---|---|---|
| Unit suites | 82/83 (1,137 tests) | 88/88 (1,172 tests) |
| Browser suites | 41/61 | 63/63 (1,322 checks) |

## What I found that you should know

1. **The browser tests were failing on Windows, but the app was fine.** 20 of 61 suites failed on `main`. Two causes, both in the test setup:
   - The test Chrome blocked mocked TMDB/OMDb replies (CORS). The old Linux sandbox did not. (15 suites)
   - Your real `.env` (TMDB and OMDb keys) was being built into the test copy of the app, so tests that expect "no key" failed. (5 suites) No real API calls were made: the tests mock or block every outside request, and Firebase was always a placeholder. Fixed in #4; I checked that 0 real values from `.env` are in the test builds now.
2. **The `library` test** was out of date after auto-follow (23 Nov). The app is right; the test data was wrong. Fixed in #9.
3. **The tick-twice bug:** the main fix is already live (PR #3, 16 Nov). #5 and #6 close two of the remaining gaps (limits 3 and 4 in handover §12). Limits 1, 2 and 5 are still open (below).
4. **The Stats page redesign is already done** (PR #1, merged 1 Oct). I checked all 6 Stats tabs on a local dev server at phone and computer width: no errors, no sideways scrolling. #10 is only a small desktop layout tidy-up.
5. The handover to-do list is out of date: home-screen shortcuts and keyboard shortcuts are already built and live.
6. There is an empty, untracked folder named `{tools,src` in your repo folder (an old `mkdir` that went wrong). It is not in git and does nothing; you can delete it.

## The two features you asked for (19 Dec)

**Light mode (#12).** Settings → Appearance. Light text passes the WCAG AA contrast level on every page I scanned (0 failures at phone and computer width). Amber buttons get a white label in light mode, because no amber colour passes with a dark label. Dark mode is unchanged: I compared screenshots of `main` and the branch pixel by pixel.

**Genre filter (#13).** Uses the genres already saved. Shows get theirs with the normal sync, so no new calls are made. Movies saved long ago or imported may have none; a "Look up 20" link fetches those only when you tap it, 3 at a time. Year filter on Movies only: shows have no year saved.

## Decisions only you can make (not done)

1. **Sync limit 1** (un-tick made offline on this device comes back after restart) needs a new per-episode "removed at" field in Firestore. That is a data-shape change.
2. **Sync limit 2** (two devices ticking the same show within ~2.5 s) needs a different write style: write only the changed episode instead of the whole show. Bigger change, needs real-device testing.
3. **Faster app start (smaller download):** the main file is 672 kB. Loading Stats/Settings only when opened would help the phone, but the service worker only saves files after they are first opened, so Stats could fail offline after a new deploy. If you want this, the service worker must also pre-save those files.
4. **Real-device check of the sync fixes.** All sync tests use a fake Firestore. Please do the phone + computer steps in #5 and #6. I did not touch your real Firebase project.

## How I worked

- Every branch was made from `main`. Plain commit messages, no Co-Authored-By or session lines.
- Tests, build and UI checks were run by me on this computer. UI checks used a local dev server with **placeholder** Firebase settings and all outside requests blocked, so no real data was touched. No paid services were used.
- claude-mem (memory plugin) was active during the session (worker running, version 17.13.0) and kept the to-do list. Its setup page still waits for your choices: http://localhost:37705/?setup=1
