# Features: WatchNext

Updated 2 Jan 2027. One list of what is built, what is waiting for review, and what is left.
Sources: merged and open pull requests on GitHub (since 1 Dec 2026), the January 2027 feature plan,
the build tracker and the audits. Plan item numbers refer to the January 2027 feature plan.

## Built and merged (22 since 1 Dec 2026)

| PR | Feature | Plan item | Merged |
|---|---|---|---|
| #4 | Make the unit and browser tests run on Windows | - | 2026-12-23 |
| #9 | Fix the library browser test after auto-follow | - | 2026-12-23 |
| #8 | Help & FAQ: explain auto-follow, previews in Add, and rewatches in Goals | - | 2026-12-23 |
| #10 | Stats on desktop: Goals under All time | - | 2026-12-23 |
| #7 | Warn once when the library cannot be saved on this device | - | 2026-12-23 |
| #5 | Sync: wait for the first download before uploading (tick-twice bug, limit 3) | - | 2026-12-23 |
| #6 | Sync: at app start, upload only shows that changed (limit 4) | - | 2026-12-23 |
| #11 | Weekend report (Dec 2026): PR links, merge order, conflicts | - | 2026-12-23 |
| #12 | Add Appearance setting: Dark, Light or Match my device | - | 2026-12-23 |
| #13 | Genre filter on Shows and Movies, Year filter on Movies | - | 2026-12-23 |
| #14 | Use LF line endings in the repo and on disk | - | 2026-12-24 |
| #15 | Sync: upload only the changed episodes, so two devices can't overwrite each other's ticks | - | 2026-12-27 |
| #16 | Sync: an episode un-ticked offline no longer comes back after a restart | - | 2026-12-27 |
| #17 | Mark as finished: the 'You finished' card for shows TMDB still lists as airing | - | 2026-12-28 |
| #19 | Show page refreshes a show's TMDB status (Ended) and episode count | - | 2026-12-28 |
| #18 | Discover: Topics (Finance and Geopolitics) | - | 2026-12-28 |
| #20 | Add On this day to Up Next | 9 | 2027-01-01 |
| #25 | Make the watch dates test work in any year | - | 2027-01-01 |
| #21 | Add By time of day to Stats Habits | 10 | 2027-01-01 |
| #22 | Add a For Letterboxd CSV export | 7 | 2027-01-01 |
| #24 | Show storage used on this device in Settings Backup | 2 | 2027-01-01 |
| #23 | Add Still watching? to Up Next for shows untouched for 60 days | 8 | 2027-01-01 |

Plan items that turned out to be built already, or covered by another feature:

- 18 (Season premiere list): skipped: covered by On the way, and by the Clean up / Duplicates cards
- 20 (Library health report): skipped: covered by On the way, and by the Clean up / Duplicates cards

## Built, PR open (7)

Built and tested, waiting for review. Nothing here is merged.

| PR | Feature | Plan item | Opened |
|---|---|---|---|
| #26 | Drop old Still watching Keep entries | audit 13 | 2027-01-01 |
| #27 | Show your average rating per season on the show page | 22 | 2027-01-01 |
| #28 | Add Worth a rewatch to Up Next | 31 | 2027-01-01 |
| #29 | Limit TMDB retries on too many requests | 47 | 2027-01-01 |
| #30 | Add Copy app info button for bug reports | 49 | 2027-01-01 |
| #31 | Add a catch-up plan to the show page | 21 | 2027-01-01 |
| #38 | Show a short What's new sheet after an update | 50 | 2027-01-02 |

## Remaining planned (37)

| Item | Feature | What it does | Size | Risk or note |
|---|---|---|---|---|
| 1 | Real-Firestore sync test | Run the sync tests against the Firestore emulator on your PC (§12.5: "not proven on real Firebase") | M | Needs Java and firebase-tools (free, local) |
| 3 | Pending uploads badge | Shows "3 changes not synced yet" when offline | S | - |
| 4 | Sync device-only extras | Spoiler shield and badges-seen sync across devices | M | **Firestore rules change** |
| 5 | Netflix history import | Imports Netflix's "viewing activity" CSV | M | none (file) |
| 6 | IMDb ratings import | Imports the IMDb ratings CSV export | M | none (file) |
| 11 | Ratings grid | A heat grid of episode ratings by season | M | Uses existing episode scores |
| 12 | App icon badge | The home-screen icon shows the number of new episodes today (Badging API) | S | iOS 16.4+ only, updates only when opened |
| 13 | Share-to-WatchNext | Android share sheet → add a title (Web Share Target) | M | Android Chrome only, not iPhone |
| 14 | Bulk actions | Multi-select in the library: drop, unfollow, add to a list | M | - |
| 15 | Split db.js / ui.css | Break the two huge files into modules (handover risk area) | L | No behaviour change. Big diff |
| 16 | Accessibility pass | Screen-reader labels, focus order and contrast across all pages | M | - |
| 17 | Push for new episodes | GitHub Actions hourly job + Firebase Cloud Messaging (planned 29 Oct) | L | **Backend-like job, FCM setup, service account secret** |
| 19 | Friend compare v2 | Watch-together list: shows you both have on the watchlist | S | none (file swap) |
| 23 | Drop reasons | Pick why you dropped a show; shown in Stats | S | - |
| 24 | Watched with | Tag who you watched with; a "shows with Mum" list | M | - |
| 25 | More imports | Import Trakt and Simkl export files | M | none (files) |
| 26 | Trakt export | Export in Trakt's file format | S | - |
| 27 | Flight mode | Cache Up Next posters for offline use | S | Storage |
| 28 | Mark next key | "N" marks the next episode on desktop | S | - |
| 29 | Fix dates for a season | Set one date for a whole imported season | S | - |
| 30 | Duplicate shows | Finds the same show saved twice | S | - |
| 32 | Weekly time budget | "8 hours a week" with a progress bar | S | - |
| 33 | Anniversary badges | 1 year since you started a favourite | S | - |
| 34 | Release radar | Digital release dates for Watchlist films | M | TMDB calls |
| 35 | Cost per hour | Service price ÷ hours watched there | M | Prices typed by you |
| 36 | Services to Subnib | Export "my services" as a Subnib backup file | S | - |
| 37 | Bengali UI | The app in Bengali | M | Needs a human check |
| 38 | Year report print | A printable year report page | S | - |
| 39 | Episode reaction card | A share image for one episode | S | - |
| 40 | Anime countdown | Time to the next episode of airing anime | S | AniList calls |
| 41 | Pin a show | Keep one show at the top of Continue watching | S | - |
| 42 | Snooze a show | Hide it from Up Next for 2 weeks | S | - |
| 43 | Film order helper | Watch order for a franchise | S | - |
| 44 | Share code for Compare | A link instead of a file | M | Needs a Firestore rules change |
| 45 | Why recommended | Discover says why it picked a title | S | - |
| 46 | Discover genre filter | Never suggest some genres | S | - |
| 48 | Poster cache cap | Keeps the cache under a size | S | - |

## Nice to have

- The catch-up plan date is not saved (marked `shortcut:` in the code).
- A `Retry-After` header given as a date (not seconds) falls back to the 1.5 / 3 / 6 s waits.
- Snooze (#34): watching an episode does not end the snooze early.
- Pin (#35): if two devices pin different shows before they sync, both stay pinned.
- Snooze and Pin are only in the show page's ⋯ menu, not on the Up Next row.
- What's new: the first list never pops up (no device has seen an older one); it is in Help.

## Improvements needed (bugs, audit findings, tech debt)

- Audit 13 ("Keep" choices on Still watching? grow forever): fix in PR #26, waiting for merge.

---
Keep this file up to date: each feature PR also updates its line here.
