const LAST_DRAWN_KEY = '@redeemy/splash-drawn-on';
const HOLD_MS = 450;
const FADE_MS = 250;

/**
 * Takes away the opening screen of public/index.html once the app can show
 * itself. On the first opening of the day the ✓ is drawn first (0.3 s, brand
 * kit "פתיחה"); otherwise, and with "reduce motion", it only fades.
 */
export function hideSplash(): void {
  const splash = document.getElementById('splash');
  if (!splash || splash.dataset.hiding) return;
  splash.dataset.hiding = 'true';

  const today = new Date().toDateString();
  let firstToday = false;
  try {
    firstToday = localStorage.getItem(LAST_DRAWN_KEY) !== today;
    localStorage.setItem(LAST_DRAWN_KEY, today);
  } catch {
    // Private mode without storage: just fade
  }
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fade = () => {
    splash.classList.add('out');
    setTimeout(() => splash.remove(), FADE_MS);
  };
  if (firstToday && !reduceMotion) {
    splash.classList.add('draw');
    setTimeout(fade, HOLD_MS);
  } else {
    fade();
  }
}
