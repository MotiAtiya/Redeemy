/* Builds the website and the daily reminder job in Vercel's Build Output format.
   --function-only skips the website (used for checking the job locally).
   Other options are passed on to `expo export`. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.vercel', 'output');
const fn = path.join(out, 'functions', 'api', 'send-reminders.func');

rmSync(path.join(root, '.vercel', 'output'), { recursive: true, force: true });
mkdirSync(fn, { recursive: true });

if (!process.argv.includes('--function-only')) {
  // --clear: Metro's cache keeps old environment values from app.config.ts
  execFileSync('npx', ['--no-install', 'expo', 'export', '--platform', 'web', '--clear', '--output-dir', path.join(out, 'static'), ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
  writeInvitePage();
}

/** The same page for invite links, whose preview shows the invite image and title (the list's name is in the message itself). */
function writeInvitePage() {
  const index = readFileSync(path.join(out, 'static', 'index.html'), 'utf8');
  const invite = index
    .replace('content="https://redeemy.vercel.app/og.png"', 'content="https://redeemy.vercel.app/og-invite.png"')
    .replace('<meta property="og:title" content="Redeemy" />', '<meta property="og:title" content="הוזמנת לרשימת אירועים ב-Redeemy" />')
    .replace(/<meta property="og:description" content="[^"]*" \/>/, '<meta property="og:description" content="ימי הולדת, ימי נישואין ואזכרות של כל המשפחה, עם תזכורת בזמן" />');
  if (!invite.includes('og-invite.png') || !invite.includes('הוזמנת')) throw new Error('index.html has no og tags to change for invite.html');
  writeFileSync(path.join(out, 'static', 'invite.html'), invite);
}

await build({
  entryPoints: [path.join(root, 'server', 'sendReminders.ts')],
  outfile: path.join(fn, 'index.js'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  tsconfig: path.join(root, 'tsconfig.json'),
  // Servers run in UTC. Set before any date is made, so a day means a day in Israel
  banner: { js: "process.env.TZ = 'Asia/Jerusalem';" },
  footer: { js: 'module.exports = module.exports.default;' },
  logLevel: 'warning',
});

writeFileSync(path.join(fn, 'package.json'), JSON.stringify({ type: 'commonjs' }));
writeFileSync(path.join(fn, '.vc-config.json'), JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.js', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 60 }));
writeFileSync(
  path.join(out, 'config.json'),
  JSON.stringify({
    version: 3,
    routes: [
      { src: '/(.*)', headers: { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Robots-Tag': 'noindex' }, continue: true },
      { src: '/sw\\.js', headers: { 'Cache-Control': 'no-cache' }, continue: true },
      { src: '/_expo/static/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
      { handle: 'filesystem' },
      { src: '/api/.*', status: 404 },
      { src: '/invite/[^/]+/?', dest: '/invite.html' },
      { src: '/(.*)', dest: '/index.html' },
    ],
    // Vercel Schedules (beta), free on Hobby (5,000 runs a month; these are about 2,400): every quarter
    // of an hour by day, every hour at night. A run picks its moment within its quarter.
    schedules: {
      'send-reminders': { schedule: '*/15 6-23 * * *', timezone: 'Asia/Jerusalem', path: '/api/send-reminders', requestMethod: 'GET' },
      'send-reminders-night': { schedule: '0 0-5 * * *', timezone: 'Asia/Jerusalem', path: '/api/send-reminders', requestMethod: 'GET' },
    },
  }, null, 2),
);
