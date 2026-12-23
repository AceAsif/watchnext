import { useSyncExternalStore } from 'react';

// Appearance: Dark (the default), Light, or Match my device. Kept on THIS device only (like Region
// and Spoiler shield). The colours live in styles.css / ui.css as tokens; light ones are under
// :root[data-theme="light"]. index.html sets data-theme before the first paint (no dark flash), with
// the same rule as resolveTheme below.

export const THEME_KEY = 'watchnext-theme-v1';
export const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Match my device' },
];
// The browser bar colour (meta theme-color) for each look: the page background.
export const BAR_COLOR = { dark: '#0d1015', light: '#f4f6f9' };

// ------------------------------------------------------------------ pure helpers
export const cleanTheme = (v) => (THEMES.some((t) => t.value === v) ? v : 'dark');
/** The look to draw: 'dark' | 'light'. prefersLight = the device asks for light. */
export const resolveTheme = (choice, prefersLight) => {
  const c = cleanTheme(choice);
  return c === 'system' ? (prefersLight ? 'light' : 'dark') : c;
};

// ------------------------------------------------------------------ device store
const storage = () => { try { return window.localStorage; } catch (e) { return null; } };
const read = () => { try { const s = storage(); return cleanTheme(s && s.getItem(THEME_KEY)); } catch (e) { return 'dark'; } };
const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null);

let choice = typeof window !== 'undefined' ? read() : 'dark';
const listeners = new Set();
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const snapshot = () => choice;

function apply() {
  if (typeof document === 'undefined') return;
  const m = media();
  const look = resolveTheme(choice, !!(m && m.matches));
  document.documentElement.dataset.theme = look;
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.setAttribute('content', BAR_COLOR[look]);
}

export function setTheme(v) {
  choice = cleanTheme(v);
  try { const s = storage(); if (s) { if (choice === 'dark') s.removeItem(THEME_KEY); else s.setItem(THEME_KEY, choice); } } catch (e) { /* blocked: works until reload */ }
  apply();
  listeners.forEach((fn) => fn());
}
export const useTheme = () => useSyncExternalStore(subscribe, snapshot, () => 'dark');

// "Match my device": follow the phone/computer when it switches between light and dark.
if (typeof window !== 'undefined') {
  const m = media();
  if (m) {
    const onChange = () => { if (choice === 'system') apply(); };
    if (m.addEventListener) m.addEventListener('change', onChange); else if (m.addListener) m.addListener(onChange);
  }
  apply();
}
