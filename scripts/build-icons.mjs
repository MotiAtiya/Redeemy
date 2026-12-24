#!/usr/bin/env node
/**
 * Builds every app icon from one drawing: the tilted ticket with a ✓.
 *
 *   node scripts/build-icons.mjs
 *
 * Writes the vector sources to assets/brand/ and renders each PNG with headless
 * Chrome (set CHROME to its path if it is not in the default macOS place).
 * The ✓ and the perforation are cut out of the ticket, so on a transparent
 * file (Android foreground, notification icon) they are real holes.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// ── The drawing, on a 100 × 100 grid ────────────────────────────────────────
// Ticket 64 × 40, corners r 6, a notch r 7 on each side, tilted 10°.
const TICKET =
  'M24 30H76A6 6 0 0 1 82 36V43A7 7 0 0 0 82 57V64A6 6 0 0 1 76 70H24A6 6 0 0 1 18 64V57A7 7 0 0 0 18 43V36A6 6 0 0 1 24 30Z';
// Five dashes, centred on the ticket's height, mark off the stub.
const PERFORATION = 'M66 35.5V64.5';
// Sits a little below the middle: a ✓ centred by its box looks high.
const CHECK = 'M32 50.5L39.5 58L53 44.5';

const THEMES = {
  light: { top: '#41806F', bottom: '#2F6A5C', ticket: '#FFFFFF', shadow: '#0E2A24' },
  dark: { top: '#173A33', bottom: '#0F2723', ticket: '#7DBDB1', shadow: '#000000' },
};

/**
 * @param {object} o
 * @param {'light'|'dark'} [o.theme]
 * @param {boolean} [o.background]  false: the ticket alone on transparent
 * @param {boolean} [o.rounded]     round the tile's corners (favicon)
 * @param {number}  [o.scale]       size of the ticket around the centre
 * @param {boolean} [o.small]       for 16–48 px: no perforation, a heavier ✓
 * @param {string}  [o.color]       ticket colour override (white silhouettes)
 * @param {boolean} [o.mark]        false: the tile alone (Android background)
 */
function svg({ theme = 'light', background = true, rounded = false, scale = 1, small = false, color, mark = true } = {}) {
  const t = THEMES[theme];
  const ticket = color ?? t.ticket;
  const rx = rounded ? ' rx="22.5"' : '';
  const tile = background
    ? `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.top}"/><stop offset="1" stop-color="${t.bottom}"/></linearGradient>` +
      `<filter id="lift" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.4" flood-color="${t.shadow}" flood-opacity="0.22"/></filter></defs>` +
      `<rect width="100" height="100"${rx} fill="url(#bg)"/>`
    : '';
  const holes = small
    ? `<path d="${CHECK}" fill="none" stroke="#000" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path d="${PERFORATION}" fill="none" stroke="#000" stroke-width="2.5" stroke-dasharray="3 3.5" stroke-linecap="round"/>` +
      `<path d="${CHECK}" fill="none" stroke="#000" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  // The mask lives in the ticket's own (unrotated) space: the ticket's rotate
  // already turns the holes with it.
  const mask =
    `<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">` +
    `<rect width="100" height="100" fill="#fff"/>${holes}</mask>`;
  if (!mark) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${tile}</svg>`;
  const place = scale === 1 ? '' : ` transform="translate(50 50) scale(${scale}) translate(-50 -50)"`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${tile}<defs>${mask}</defs>` +
    `<g${place}><g${background ? ' filter="url(#lift)"' : ''}>` +
    `<path d="${TICKET}" transform="rotate(-10 50 50)" fill="${ticket}" mask="url(#cut)"/></g></g></svg>`
  );
}

// ── What gets written ───────────────────────────────────────────────────────
// Android's adaptive canvas shows its middle two thirds, so the ticket there is
// 2/3 the size; a maskable web icon keeps it inside the 80 % safe circle.
const WHITE = { background: false, color: '#FFFFFF' };
const OUT = [
  // Vector sources
  { file: 'assets/brand/icon.svg', svg: svg() },
  { file: 'assets/brand/icon-dark.svg', svg: svg({ theme: 'dark' }) },
  { file: 'assets/brand/mark.svg', svg: svg(WHITE) },
  // iPhone / Android / Expo
  { file: 'assets/images/icon.png', size: 1024, svg: svg() },
  { file: 'assets/images/android-icon-foreground.png', size: 1024, svg: svg({ ...WHITE, scale: 2 / 3 }) },
  { file: 'assets/images/android-icon-background.png', size: 1024, svg: svg({ mark: false }) },
  { file: 'assets/images/android-icon-monochrome.png', size: 1024, svg: svg({ ...WHITE, scale: 2 / 3 }) },
  { file: 'assets/images/notification-icon.png', size: 96, svg: svg({ ...WHITE, scale: 1.25, small: true }) },
  // Android 12+ crops the splash image to the same middle circle.
  { file: 'assets/images/splash-icon.png', size: 1024, svg: svg({ ...WHITE, scale: 2 / 3 }) },
  // In-app logos (sign-in, onboarding, settings round the corners themselves)
  { file: 'assets/images/logo-light.png', size: 412, svg: svg() },
  { file: 'assets/images/logo-dark.png', size: 412, svg: svg({ theme: 'dark' }) },
  // Browser
  { file: 'assets/images/favicon.png', size: 48, svg: svg({ rounded: true, small: true }) },
  { file: 'public/apple-touch-icon.png', size: 180, svg: svg() },
  { file: 'public/icon-192.png', size: 192, svg: svg() },
  { file: 'public/icon-512.png', size: 512, svg: svg() },
  { file: 'public/icon-maskable-512.png', size: 512, svg: svg({ scale: 0.85 }) },
];

const work = mkdtempSync(join(tmpdir(), 'redeemy-icons-'));
try {
  for (const item of OUT) {
    const target = join(ROOT, item.file);
    mkdirSync(resolve(target, '..'), { recursive: true });
    if (!item.size) {
      writeFileSync(target, item.svg + '\n');
      continue;
    }
    const page = join(work, 'page.html');
    const sized = item.svg.replace('<svg ', `<svg width="${item.size}" height="${item.size}" style="display:block" `);
    writeFileSync(page, `<!doctype html><html><head><style>html,body{margin:0;background:transparent}</style></head><body>${sized}</body></html>`);
    execFileSync(CHROME, [
      '--headless=new',
      '--disable-gpu',
      `--user-data-dir=${join(work, 'profile')}`,
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      `--window-size=${item.size},${item.size}`,
      `--screenshot=${target}`,
      `file://${page}`,
    ], { stdio: 'ignore' });
    console.log(`${item.file}  ${item.size}×${item.size}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
