const HOLD_MS = 450;
const FADE_MS = 250;

/**
 * Takes away the opening screen of public/index.html once the app can show
 * itself: the ✓ is drawn first (0.3 s, brand kit "פתיחה"), then it fades.
 * With "reduce motion" it only fades.
 */
export function hideSplash(): void {
  const splash = document.getElementById('splash');
  if (!splash || splash.dataset.hiding) return;
  splash.dataset.hiding = 'true';

  const fade = () => {
    splash.classList.add('out');
    setTimeout(() => splash.remove(), FADE_MS);
  };
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    fade();
  } else {
    splash.classList.add('draw');
    setTimeout(fade, HOLD_MS);
  }
}
