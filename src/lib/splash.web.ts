/** The ✓ of the opening screen is done this long after the page started (0.15 s wait + 0.5 s, in index.html), plus a beat to see it. */
const CHECK_DONE_MS = 850;
const FADE_MS = 250;

/**
 * Takes away the opening screen of public/index.html once the app can show
 * itself. Its ✓ starts drawing as soon as the page shows (brand kit
 * "פתיחה"); a fast start waits for the ✓ to finish, a slow one fades at once.
 * With "reduce motion" the ✓ is there from the start and it fades at once.
 */
export function hideSplash(): void {
  const splash = document.getElementById('splash');
  if (!splash || splash.dataset.hiding) return;
  splash.dataset.hiding = 'true';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = reduceMotion ? 0 : Math.max(0, CHECK_DONE_MS - performance.now());
  setTimeout(() => {
    splash.classList.add('out');
    setTimeout(() => splash.remove(), FADE_MS);
  }, wait);
}
