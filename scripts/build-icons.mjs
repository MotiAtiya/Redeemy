#!/usr/bin/env node
/**
 * Builds every app icon from one drawing: the tilted ticket with a ✓, and the
 * images shown when a link to the site is shared (brand kit, "תמונת שיתוף").
 *
 *   node scripts/build-icons.mjs
 *
 * Writes the vector sources to assets/brand/ and renders each PNG with headless
 * Chrome (set CHROME to its path if it is not in the default macOS place).
 * The ✓ and the perforation are cut out of the ticket, so on a transparent
 * file (Android foreground, notification icon) they are real holes.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

// The occasions drawing (a calendar with a heart), white on teal, for the invite image.
const CALENDAR =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="24 20 72 76" style="width:230px;height:243px"><g transform="rotate(-8 60 60)">' +
  '<rect x="30" y="34" width="60" height="56" rx="9" fill="#FFFFFF"/><path d="M30 43A9 9 0 0 1 39 34H81A9 9 0 0 1 90 43V50H30Z" fill="#DDF0EB"/>' +
  '<rect x="42" y="27" width="6" height="14" rx="3" fill="#24544A"/><rect x="72" y="27" width="6" height="14" rx="3" fill="#24544A"/>' +
  '<path d="M0 7C-6 3 -10 -1 -10 -5A5 5 0 0 1 0 -7A5 5 0 0 1 10 -5C10 -1 6 3 0 7Z" transform="translate(60 69) scale(1.5)" fill="#387466" stroke="#387466" stroke-width="1" stroke-linejoin="round"/>' +
  '</g></svg>';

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
  // Link previews (WhatsApp, Telegram, Facebook): 1200 × 630, everything in the
  // middle square, because WhatsApp sometimes crops to one.
  { file: 'public/og.png', width: 1200, height: 630, html: sharePage(
    `<div style="width:300px;height:300px;margin:-60px 0 -50px">${svg({ background: false })}</div>` +
    `<div class="word" style="font-size:112px">Redeemy</div>`) },
  { file: 'public/og-invite.png', width: 1200, height: 630, html: sharePage(
    `${CALENDAR}<div class="title">הוזמנת לרשימת אירועים</div>` +
    `<div style="display:flex;align-items:center;gap:6px;opacity:.85;direction:ltr"><div style="width:60px;height:60px;margin:-8px -2px -8px -6px">${svg({ background: false })}</div><div class="word" style="font-size:38px">Redeemy</div></div>`) },
];

/** A share image page: the teal tile's gradient with its content centred. The wordmark is Rubik 700 (brand kit). */
function sharePage(content) {
  return '<!doctype html><html dir="rtl"><head><meta charset="utf-8">' +
    '<link href="https://fonts.googleapis.com/css2?family=Rubik:wght@700&display=block" rel="stylesheet">' +
    '<style>html,body{margin:0}body{width:1200px;height:630px;background:linear-gradient(#41806F,#2F6A5C);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font-family:Rubik,sans-serif;color:#fff}' +
    '.word{font-weight:700;letter-spacing:-.01em}.title{font-weight:700;font-size:54px;line-height:1.2}svg{display:block;width:100%;height:100%}</style></head>' +
    `<body>${content}</body></html>`;
}


// iPhone startup images for the home-screen app: the opening screen of
// public/index.html (its #splash styles and markup), at each screen size.
// One per size, in the brand teal for light and dark alike: with a light and a
// dark one, iOS showed the dark one to a light phone. The home-screen app's
// page starts under the opaque status bar, so the picture is centred in the
// part below it (the bar's height, last), or the ticket would jump when the
// page takes over; index.html is told the same heights (splash-fit).
const IPHONES = [
  // CSS width × height, pixel ratio, status bar
  [440, 956, 3, 62], [402, 874, 3, 62], [420, 912, 3, 62], [430, 932, 3, 59], [393, 852, 3, 59], [428, 926, 3, 47],
  [390, 844, 3, 47], [375, 812, 3, 44], [414, 896, 3, 44], [414, 896, 2, 48], [375, 667, 2, 20],
];
const INDEX_HTML = join(ROOT, 'public/index.html');
const indexHtml = readFileSync(INDEX_HTML, 'utf8');
const splashCss = indexHtml.match(/\/\* splash:start \*\/([\s\S]*?)\/\* splash:end \*\//)?.[1];
const splashMarkup = indexHtml.match(/<div id="splash"[\s\S]*?<div class="word">Redeemy<\/div>\s*<\/div>/)?.[0];
if (!splashCss || !splashMarkup) throw new Error('public/index.html: #splash styles or markup not found');
for (const [w, h, dpr, bar] of IPHONES) {
  {
    OUT.push({
      file: `public/splash/${w * dpr}x${h * dpr}.png`,
      width: w, height: h, dpr,
      // A box of the screen's size, not the window: headless Chrome keeps its
      // window at least 500px wide, which put the ticket right of the middle.
      html: '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}' + splashCss +
        `.screen{position:relative;width:${w}px;height:${h}px;overflow:hidden}.screen #splash{position:absolute;top:${bar}px;animation:none}.screen #splash .check{animation:none;stroke-dashoffset:105}` +
        // Behind the status bar: the colour at the top of the opening screen
        '.screen{background:#41806f}' +
        `</style></head><body><div class="screen">${splashMarkup}</div></body></html>`,
    });
  }
}

const work = mkdtempSync(join(tmpdir(), 'redeemy-icons-'));
try {
  for (const item of OUT) {
    const target = join(ROOT, item.file);
    mkdirSync(resolve(target, '..'), { recursive: true });
    if (!item.size && !item.html) {
      writeFileSync(target, item.svg + '\n');
      continue;
    }
    const page = join(work, 'page.html');
    const width = item.width ?? item.size;
    const height = item.height ?? item.size;
    if (item.html) {
      writeFileSync(page, item.html);
    } else {
      const sized = item.svg.replace('<svg ', `<svg width="${item.size}" height="${item.size}" style="display:block" `);
      writeFileSync(page, `<!doctype html><html><head><style>html,body{margin:0;background:transparent}</style></head><body>${sized}</body></html>`);
    }
    execFileSync(CHROME, [
      '--headless=new',
      '--disable-gpu',
      `--user-data-dir=${join(work, 'profile')}`,
      '--hide-scrollbars',
      `--force-device-scale-factor=${item.dpr ?? 1}`,
      ...(item.scheme ? [`--blink-settings=preferredColorScheme=${item.scheme === 'dark' ? 0 : 1}`] : []),
      '--default-background-color=00000000',
      `--window-size=${width},${height}`,
      // Time for the web font of the share images
      ...(item.html ? ['--virtual-time-budget=5000'] : []),
      `--screenshot=${target}`,
      `file://${page}`,
    ], { stdio: 'ignore' });
    console.log(`${item.file}  ${width * (item.dpr ?? 1)}×${height * (item.dpr ?? 1)}`);
  }
  writeStartupImageLinks();
} finally {
  rmSync(work, { recursive: true, force: true });
}

/**
 * Lists the startup images in public/index.html, between its startup-images
 * markers, with the script that marks the opening screen's time (splashing)
 * and, in the home-screen app, gives it the height under the status bar.
 */
function writeStartupImageLinks() {
  const links = IPHONES.map(([w, h, dpr]) =>
    `    <link rel="apple-touch-startup-image" media="screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" href="/splash/${w * dpr}x${h * dpr}.png" />`);
  const bars = Object.fromEntries(IPHONES.map(([, h, dpr, bar]) => [`${h}x${dpr}`, bar]));
  links.push(
    '    <script>',
    '      (function () {',
    "        var root = document.documentElement;",
    "        root.classList.add('splashing');",
    `        var bar = navigator.standalone && ${JSON.stringify(bars)}[screen.height + 'x' + window.devicePixelRatio];`,
    "        if (!bar) return;",
    "        root.classList.add('splash-fit');",
    "        root.style.setProperty('--splash-h', screen.height - bar + 'px');",
    '      })();',
    '    </script>',
  );
  const html = readFileSync(INDEX_HTML, 'utf8').replace(
    /(<!-- startup-images:start[^>]*-->\n)[\s\S]*?(\s*<!-- startup-images:end -->)/,
    (_, start, end) => start + links.join('\n') + '\n    ' + end.trim(),
  );
  writeFileSync(INDEX_HTML, html);
}
