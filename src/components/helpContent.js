// Help & FAQ text (Settings → Help & FAQ). Plain data, so it is easy to update.
// When you build a new feature, add or change an entry here (see the handover's checklist).
//
// Each section: { id, title, items: [{ id, q, a, steps? }] }
//   q      the question or topic (short)
//   a      one or two short paragraphs (array of strings)
//   steps  optional bullet list (array of strings)
// The "shortcuts" section also shows the keyboard list from keyboardShortcutsLogic.js
// (one source, so the help never goes out of date).
//
// Keep it simple: short sentences, plain words, the real button names in “quotes”.

export const HELP_SECTIONS = [
  {
    id: 'start',
    title: 'Getting started',
    items: [
      {
        id: 'what',
        q: 'What is WatchNext?',
        a: [
          'A tracker for the TV shows and movies you watch. It shows what to watch next, what is coming soon and your stats. No ads.',
          'Your library is saved in this browser. Sign in with Google (Settings → Sync across devices) to keep it on all your devices.',
        ],
      },
      {
        id: 'add',
        q: 'How do I add a show or a movie?',
        a: ['Tap the search button at the top (🔍) and type a name.'],
        steps: [
          'Show: “Follow” adds it to your shows. “＋ Watchlist” saves it for later.',
          'Movie: “Watched it” logs it as watched today. “＋ Watchlist” saves it for later.',
          'You can also use “＋ Add” on the Shows or Movies tab.',
        ],
      },
      {
        id: 'mark',
        q: 'How do I mark an episode as watched?',
        a: [
          'On Up Next, tap the round button next to a show to mark its next episode. A message with “Undo” appears in case you tapped by mistake.',
          'On a show page, open a season and tap the round button next to any episode. “Mark season watched” marks the whole season.',
          'Marking an episode of a show that is only on your Watchlist follows the show and takes it off the Watchlist, so it appears on Shows and Up Next.',
        ],
      },
      {
        id: 'tabs',
        q: 'What are the six tabs?',
        steps: [
          'Up Next: shows you are watching, new episodes coming soon, and “What should I watch tonight?”.',
          'Shows: all your shows, with filters (Status, Platform), sort and “On my services”.',
          'Movies: every film you have watched, and Collections (film series).',
          'Watchlist: things to watch later, your lists, what is new on your services, and Discover.',
          'Stats: goals, year and month in review, habits, rankings, badges and a world map.',
          'Settings: sync, region, your services, imports, backups and this help.',
        ],
      },
    ],
  },
  {
    id: 'shows',
    title: 'Shows & episodes',
    items: [
      {
        id: 'rewatch-one',
        q: 'I watched an episode again (a rewatch). How do I log it?',
        a: [
          'On the show page, tap “+1” next to the episode. It counts one more watch and keeps the date you first watched it. A message with “Undo” appears in case of a mistake.',
        ],
      },
      {
        id: 'rewatch-mode',
        q: 'How do I rewatch a whole show?',
        a: [
          'On the show page tap ⋯ → “Start a rewatch”. Up Next then shows your next rewatch episode (marked “rewatching”). Your first watch dates are kept.',
          'When you finish, or want to stop, tap ⋯ → “End this rewatch”.',
        ],
      },
      {
        id: 'rate',
        q: 'How do I rate a show or an episode, or add a note?',
        a: [
          'Show: use “Your rating” on the show page. Half stars are allowed.',
          'Episode: after you watch it, tap the speech bubble on the episode row. You can give stars, pick a reaction and write a note. All your notes are in Stats → “Your notes”.',
        ],
      },
      {
        id: 'summary',
        q: 'How do I read what an episode is about?',
        a: ['Tap the episode title on the show page. The summary opens under it.'],
      },
      {
        id: 'drop',
        q: 'I stopped watching a show. What do I do?',
        a: [
          'On the show page tap ⋯ → “Drop this show”. It leaves Up Next but stays in your library under Shows → Status → Dropped.',
          'Changed your mind? Tap ⋯ → “Resume watching”.',
        ],
      },
      {
        id: 'mark-finished',
        q: 'I watched the last episode but there is no “You finished” card. Why?',
        a: [
          'The card waits until TMDB says the show has ended. Sometimes TMDB still says it is airing after the final season.',
          'If you know it has ended, open the show page and tap ⋯ → “Mark as finished”. The card appears, and the choice syncs to your other devices.',
          'Wrong? Tap ⋯ → “Not finished after all”. If new episodes come out later, the show stops counting as finished on its own.',
        ],
      },
      {
        id: 'dates',
        q: 'The watch dates are wrong. Can I fix them?',
        a: ['Yes. On the show page tap ⋯ → “Fix watch dates…” and choose the right dates.'],
      },
      {
        id: 'genre-filter',
        q: 'Can I see only one genre, or movies from one year?',
        a: [
          'Yes. On Shows, tap “Genre” next to Platform. On Movies, tap “Genre” or “Year” under Sort. “Clear” shows everything again.',
          'Genres come from TMDB. A show gets them at its next sync. Movies saved long ago or imported may have none: when you pick a genre, tap “Look up” to fetch them (20 at a time).',
        ],
      },
      {
        id: 'favourite',
        q: 'How do I keep my favourite shows at the top?',
        a: ['Tap the heart (♥) on the show page. Favourites come first on Shows and Up Next.'],
      },
      {
        id: 'wrong-show',
        q: 'The show has the wrong poster or episodes.',
        a: ['It is probably matched to the wrong show on TMDB. On the show page tap ⋯ → “Fix TMDB match” and pick the right one.'],
      },
      {
        id: 'people',
        q: 'Can I follow an actor or director?',
        a: [
          'Yes. On a show page or a movie, open the cast, tap a person and tap “Follow”. Their new films and shows appear on Up Next.',
        ],
      },
      {
        id: 'where',
        q: 'Where can I stream a show?',
        a: [
          'The show page shows “Streaming in …” for your region. Set your country in Settings → Region and tick the services you pay for in Settings → My services.',
        ],
      },
    ],
  },
  {
    id: 'movies',
    title: 'Movies',
    items: [
      {
        id: 'movie-again',
        q: 'I watched a movie again.',
        a: ['Search for it and tap “Log rewatch”. Each viewing is listed when you open the movie.'],
      },
      {
        id: 'movie-date',
        q: 'How do I change the date I watched a movie?',
        a: ['Open the movie, pick the viewing and tap “Change date”. Only that one viewing changes.'],
      },
      {
        id: 'movie-wrong',
        q: 'The movie is the wrong film (same name, different year).',
        a: ['Open the movie and use “Fix match”. The search uses the year too, so you can pick the right film.'],
      },
      {
        id: 'saved-as',
        q: 'A viewing says “Saved as …” with a different name.',
        a: [
          'That viewing was saved under another name (an import or an old title). The sheet always shows the film’s current name and poster.',
          'If it really was a different film, tap “Fix match”. If it’s the same film, tap “Use the new name”. Settings → Old movie names can update them all at once.',
        ],
      },
      {
        id: 'collections',
        q: 'What are Collections?',
        a: [
          'Movies → Collections groups film series, like all the Harry Potter films. It shows which ones you have seen, and “Add next to watchlist” adds the next one.',
        ],
      },
      {
        id: 'lists',
        q: 'Can I make my own lists?',
        a: ['Yes. Use “Add to a list” on a show page or a movie. Your lists are in Watchlist → Lists.'],
      },
    ],
  },
  {
    id: 'find',
    title: 'Finding what to watch',
    items: [
      {
        id: 'watch-links',
        q: 'How do I open a show or movie in Netflix, Stan or another app?',
        a: [
          'On a show page, a movie, or a movie on your Watchlist, tap a button like “▶ Netflix”. It opens that service’s search for the title. The services you ticked in Settings → My services come first.',
          '“All options” opens a page listing every service that has it, with direct links (from TMDB and JustWatch). When it isn’t streaming anywhere but you can buy or rent it, the button says “Buy or rent” instead.',
        ],
      },
      {
        id: 'read-first',
        q: 'Can I read about a show or movie before I watch it?',
        a: [
          'Yes. In Search, tap a result’s poster or name to see its description, trailer, scores, where to watch and cast, then Follow it, add it to your Watchlist or mark it watched from there. Nothing is added just by looking.',
          'The same works in “＋ Add” on the Shows and Movies tabs: tap a result to read about it before you add it.',
          'On the Watchlist, tap a movie for the same details, then “I watched it” when you have. Tap a show to open its page: the About card has the description, and the Trailer button and scores are there too.',
        ],
      },
      {
        id: 'tonight',
        q: 'What should I watch tonight?',
        a: [
          'Tap “What should I watch tonight?” on Up Next. Pick how much time you have and your mood, and it suggests something from your shows and watchlist.',
        ],
      },
      {
        id: 'discover',
        q: 'How does Discover work?',
        a: [
          'Watchlist → Discover suggests new shows and movies based on what you watch and rate, including “Hidden gems” and an anime row.',
          'Tap × on a card for “Not interested”, and it won’t be suggested again. You can bring it back in Settings → Hidden from Discover.',
          '“Movie night” finds a new movie for tonight from your time and mood.',
        ],
      },
      {
        id: 'topics',
        q: 'How do I find shows about a topic like finance?',
        a: [
          'Watchlist → Discover → Topics: tap Finance or Geopolitics. You see popular shows and movies on that subject that are not in your library yet.',
          'Use Shows, Movies or Both, “Documentaries only”, and “On my services” to narrow the list. Tap a title to read about it and add it to your Watchlist.',
          'Topics come from TMDB keywords added by its users, so now and then a title is only loosely on the subject.',
        ],
      },
      {
        id: 'new-on',
        q: 'What is new on my streaming services?',
        a: ['Watchlist → New shows titles that arrived this week on the services you ticked in Settings → My services.'],
      },
      {
        id: 'scores',
        q: 'What are the IMDb, Rotten Tomatoes and Metacritic scores?',
        a: [
          'They appear on show pages, movies and the Watchlist. Tap a score to open that website. TV shows often only have an IMDb score.',
          'In Watchlist → Queue, the “Highest rated” sort uses these scores. Open a season on a show page to see each episode’s IMDb score; the season’s best episode is marked “best”.',
        ],
      },
      {
        id: 'queue-time',
        q: 'How long will my watchlist take?',
        a: ['Watchlist → Queue shows the total time to finish it at your usual pace. Sort by “Quickest first” to find short ones.'],
      },
      {
        id: 'calendar',
        q: 'Can I put new episodes in my phone’s calendar?',
        a: [
          'Yes. On Up Next → “On the way”, tap “Add to calendar”. It makes a file that works with iPhone, Google and Outlook calendars.',
          'It is a copy of the dates at that moment. Do it again later to add new episodes; it offers to add only the ones you haven’t added before.',
        ],
      },
      {
        id: 'on-this-day',
        q: 'What is “On this day” on Up Next?',
        a: [
          'It shows what you watched on today’s date in earlier years, newest first (up to 4 rows). Tap a show to open it.',
          'Episodes count on the day you first watched them. Days that only hold a big import are left out, because those dates are when you imported, not when you watched.',
        ],
      },
      {
        id: 'still-watching',
        q: 'What is “Still watching?” on Up Next?',
        a: [
          'It lists up to 3 shows in Continue watching that you have not watched for 60 days or more. “Drop” drops the show (you can bring it back from its page). “Keep” hides it here for another 60 days.',
          '“Keep” is saved on this device only.',
        ],
      },
      {
        id: 'icon-badge',
        q: 'What is the number on the app icon?',
        a: [
          'If you installed WatchNext as an app, its icon shows how many episodes of your shows air today. It updates when you open Up Next, not in the background.',
          'It works on Windows, Mac and Android. On iPhone and iPad it needs iOS 16.4 or later, the app on your Home Screen, and notifications allowed.',
        ],
      },
      {
        id: 'notifications',
        q: 'Does WatchNext send notifications or reminders for new episodes?',
        a: [
          'Not yet. Notifications (an alert when a new episode comes out) are a feature we are working on.',
          'For now, go to Up Next → “On the way” and tap “Add to calendar”. Open the file and the episodes appear on their air days in your phone or computer calendar, where you can turn on your calendar’s own reminders.',
        ],
      },
      {
        id: 'light',
        q: 'Is there a light mode?',
        a: [
          'Yes. Settings → Appearance: choose “Dark”, “Light” or “Match my device” (it follows your phone or computer when it switches between light and dark).',
          'It is kept on this device only, so choose it on each phone or computer you use.',
        ],
      },
      {
        id: 'spoilers',
        q: 'How do I avoid spoilers?',
        a: [
          'Turn on Settings → Spoiler shield. Episodes you haven’t watched show as “Episode 6” with no title or summary. Tap an episode, then “Show anyway”, to see one.',
        ],
      },
    ],
  },
  {
    id: 'stats',
    title: 'Stats & badges',
    items: [
      {
        id: 'goals',
        q: 'Can I set a goal for the year?',
        a: [
          'Yes. Open Stats → Overview and tap the Goals card. Set a target for episodes, movies or hours.',
          'A rewatch counts toward the year you rewatched it (with “+1” or Rewatch mode), not the year you first watched it.',
        ],
      },
      {
        id: 'review',
        q: 'What are Year in review and Month in review?',
        a: [
          'Summaries of what you watched, in Stats → Overview. “Save image” makes a picture you can share. “This month vs last year” compares this month with the same month last year.',
          'A rewatch counts in the month you rewatched (with “+1” or Rewatch mode); the first watch stays in its own month.',
        ],
      },
      {
        id: 'time-of-day',
        q: 'What is “By time of day” in Habits?',
        a: [
          'Stats → Habits shows when you watch: morning, afternoon, evening, night or late night, on this device’s clock. It follows the year picker above it.',
          'Bulk-marked batches (imports, “mark season watched”) are left out, because their time is when you marked them, not when you watched.',
        ],
      },
      {
        id: 'binges-genres',
        q: 'What are Biggest binges and Genres over time?',
        a: [
          'Biggest binges (Stats → Habits) lists the most episodes of one show you watched in one day. Imports and “mark season watched” are left out.',
          'Genres over time (Stats → Breakdown) shows how much of each year’s watching was each of your top genres, and which genre is rising or falling.',
        ],
      },
      {
        id: 'badges',
        q: 'How do badges work?',
        a: [
          'Stats → Badges has 17 badges. Most have 6 levels: Bronze, Silver, Gold, Platinum, Diamond and Legend. When you reach a new level, a “New badge!” note appears.',
          '“Watch it Hot” counts episodes you watch within 24 hours of airing (on the air day or the day after). It counts episodes you tick from now on, because the app saves the air date when you tick one.',
          '“Hot Ticket” is a rare badge with one level: watch 10 different films within a week of their release date.',
        ],
      },
      {
        id: 'compare',
        q: 'How do I compare with a friend?',
        a: [
          'Open Stats → Friends. Tap “Share mine” and send the file to your friend; they open it in Stats → Friends → “Open a friend’s file”, and you do the same with theirs.',
          'You see your taste match, what you have both watched, and what they loved (4★ or more, or ♥) that you haven’t seen. The file holds only titles, ratings, ♥ and what you finished.',
        ],
      },
      {
        id: 'world',
        q: 'What is the World tab?',
        a: ['A map of the countries and languages of everything you have watched.'],
      },
    ],
  },
  {
    id: 'shortcuts',
    title: 'Shortcuts',
    items: [
      {
        id: 'keys',
        q: 'Keyboard shortcuts (computer)',
        a: [
          'On a computer you can use these keys. They don’t work while you are typing in a box. Press ? anywhere to see this list.',
        ],
        keys: true,
      },
      {
        id: 'icon',
        q: 'App icon shortcuts',
        a: [
          'If you installed WatchNext as an app, the app icon has three shortcuts: Up Next, Search and Tonight.',
        ],
        steps: [
          'Windows: right-click the WatchNext icon on the taskbar or in the Start menu.',
          'Android: press and hold the app icon.',
          'Mac: right-click the icon in the Dock.',
          'iPhone and iPad: not available. Apple doesn’t support this for web apps yet.',
        ],
      },
      {
        id: 'install',
        q: 'How do I install WatchNext as an app?',
        steps: [
          'iPhone: open the site in Safari, tap Share → “Add to Home Screen”.',
          'Android: in Chrome, tap ⋮ → “Add to Home screen” or “Install app”.',
          'Windows or Mac: in Chrome or Edge, click the install icon at the right of the address bar.',
        ],
      },
    ],
  },
  {
    id: 'data',
    title: 'Sync, backup & your data',
    items: [
      {
        id: 'sources',
        q: 'Where does WatchNext get its show and movie information?',
        a: [
          'Details, posters, cast and trailers come from The Movie Database (TMDB). This product uses the TMDB API but is not endorsed or certified by TMDB.',
          'Where-to-watch data is by JustWatch (through TMDB), scores come from the OMDb API, and anime details from AniList. The full credits are at the bottom of Settings and of this page.',
        ],
      },
      {
        id: 'sync',
        q: 'How do I use WatchNext on my phone and computer?',
        a: [
          'Sign in with Google in Settings → Sync across devices, on each device. Your shows, movies, ratings, goals, lists and the people you follow then sync by themselves.',
        ],
      },
      {
        id: 'device-only',
        q: 'Which settings stay on one device only?',
        a: ['These don’t sync. Set them on each phone or computer you use:'],
        steps: [
          'Region and My services',
          'Spoiler shield',
          'Your recent changes (the undo list)',
          'Calendar export memory, saved scores and badge notes',
        ],
      },
      {
        id: 'undo',
        q: 'I changed something by mistake. Can I undo it?',
        a: ['Yes. Settings → Your recent changes lists your last 50 changes. Tap “Undo” on the one you want to take back.'],
      },
      {
        id: 'backup',
        q: 'How do I make a backup?',
        a: [
          'Settings → Backup → download a backup file now and then. You can restore it on any device from the same card.',
          'If dates were lost, “Bring back first watch dates” takes the first dates from an older backup.',
        ],
      },
      {
        id: 'import',
        q: 'Can I bring my history from Letterboxd or TV Time?',
        a: [
          'Letterboxd: on letterboxd.com go to Settings → Import & Export → “Export your data”. Then in WatchNext open Settings → Import from Letterboxd and choose the zip file.',
          'TV Time: Settings → Import TV Time history has the steps.',
        ],
      },
      {
        id: 'tmdb-key',
        q: 'Do I need a TMDB API key?',
        a: [
          'No. WatchNext has one built in. Only add your own in Settings → TMDB API key if you are asked to.',
        ],
      },
      {
        id: 'storage-use',
        q: 'How much space does WatchNext use on this device?',
        a: [
          'Settings → Backup shows it: your library, and the caches and settings kept only on this device. A browser allows about 5 MB per site.',
          'When it says “Nearly full”, download a backup. Never clear the site’s data in the browser: that erases this device’s library.',
        ],
      },
      {
        id: 'csv',
        q: 'Can I get my data into Excel or Power BI?',
        a: ['Yes. Settings → Export for Power BI downloads CSV files: one for your episodes, one for your shows and one for your movies.'],
      },
      {
        id: 'letterboxd-export',
        q: 'Can I send my films to Letterboxd?',
        a: [
          'Yes. Settings → Export for Power BI → “For Letterboxd” saves a CSV file. On letterboxd.com go to Settings → Import & Export → “Import your data” and choose that file.',
          'Each viewing is one row with its date and rating; a second viewing of a film is marked as a rewatch. Films on your Watchlist are not included.',
        ],
      },
    ],
  },
  {
    id: 'faq',
    title: 'Problems & FAQ',
    items: [
      {
        id: 'clear-data',
        q: 'Should I “Clear site data” or clear the browser’s storage?',
        a: [
          'No, please don’t. Your library lives in the browser, so clearing site data erases it on that device. If something looks wrong, try the steps below first, and make a backup (Settings → Backup).',
        ],
      },
      {
        id: 'old-version',
        q: 'The app looks old after an update.',
        steps: [
          'iPhone: close the app fully (swipe it away) and open it again.',
          'Computer: press Ctrl+Shift+R (Cmd+Shift+R on a Mac).',
          'Still old? Wait a few minutes; the update may still be going live.',
        ],
      },
      {
        id: 'no-posters',
        q: 'There are no posters or episodes.',
        a: [
          'Check you are online. Your own library works offline, but posters, episodes and scores need the internet.',
        ],
      },
      {
        id: 'no-scores',
        q: 'I don’t see IMDb or Rotten Tomatoes scores.',
        a: [
          'Scores need the internet, and some titles have no scores. New titles are checked again after a few days.',
        ],
      },
      {
        id: 'missing-on-device',
        q: 'My shows are missing on my other device.',
        a: [
          'Make sure you are signed in with the same Google account on both devices (Settings → Sync across devices). Changes take a few seconds to arrive.',
        ],
      },
      {
        id: 'sign-in-cancelled',
        q: 'Google sign-in says “cancelled” or “blocked”.',
        a: [
          '“Cancelled” means the Google window was closed before you finished. Nothing changed: tap “Sign in with Google” again in Settings → Sync across devices.',
          '“Blocked” means the browser stopped the Google window. Allow pop-ups for this site, then try again.',
        ],
      },
      {
        id: 'other-account',
        q: 'It asks about a different Google account.',
        a: [
          'This device already holds a library from another Google account. Read the message carefully and choose. If you’re not sure, press “Cancel”: it signs out again and nothing changes.',
        ],
      },
      {
        id: 'delete',
        q: 'What is the difference between “Delete all data” and “Delete everywhere”?',
        a: [
          '“Delete all data” clears this device only; your cloud copy stays. “Delete everywhere” deletes your library on all your devices and in the cloud. Both are in the Danger zone at the bottom of Settings. Make a backup first.',
        ],
      },
    ],
  },
];
