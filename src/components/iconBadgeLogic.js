// App icon badge (Badging API): the home-screen / taskbar icon shows how many episodes of your
// followed shows air today. Set when Up Next opens (web apps can't update it in the background).
// Works where the browser supports it (installed app on Windows, Mac, Android Chrome; iPhone 16.4+
// only when added to the Home Screen with notifications allowed). Elsewhere nothing happens.

/** items: buildUpNext(...).items; today 'YYYY-MM-DD' -> episodes airing today. */
export const airingToday = (items, today) => (items || []).filter((it) => it && it.date === today).length;

/** Shows n on the icon, or clears it for 0. nav: window.navigator. Never throws. */
export function setIconBadge(nav, n) {
  try {
    if (!nav || typeof nav.setAppBadge !== 'function') return false;
    const p = n > 0 ? nav.setAppBadge(n) : nav.clearAppBadge ? nav.clearAppBadge() : nav.setAppBadge(0);
    if (p && typeof p.catch === 'function') p.catch(() => {}); // refused (no permission): ignore
    return true;
  } catch {
    return false;
  }
}
