/** Matches the fade of #splash.out in public/index.html. */
const FADE_MS = 150;
/** Longer than the ✓ (0.35 s), in case its animation never runs (a page opened in the background). */
const CHECK_WAIT_LIMIT_MS = 400;

/**
 * Takes away the opening screen of public/index.html as soon as the app can
 * show itself. Its ✓ starts drawing the moment the page shows (brand kit
 * "פתיחה"); if it is still being drawn, it is let finish (at most 0.35 s
 * after the page showed), so the opening screen never holds a ready app longer.
 */
export function hideSplash(): void {
  const splash = document.getElementById('splash');
  if (!splash || splash.dataset.hiding) return;
  splash.dataset.hiding = 'true';

  const check = splash.querySelector('.check')?.getAnimations?.()[0];
  const checkDone = check ? check.finished.catch(() => undefined) : Promise.resolve();
  const limit = new Promise((resolve) => setTimeout(resolve, CHECK_WAIT_LIMIT_MS));
  void Promise.race([checkDone, limit]).then(() => {
    splash.classList.add('out');
    setTimeout(() => {
      splash.remove();
      // The page behind it in the app's own colours again (index.html)
      document.documentElement.classList.remove('splashing', 'splash-fit');
    }, FADE_MS);
  });
}
