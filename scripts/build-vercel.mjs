/* Builds the website and the daily reminder job in Vercel's Build Output format.
   --function-only skips the website (used for checking the job locally).
   Other options are passed on to `expo export`. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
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
      { src: '/(.*)', dest: '/index.html' },
    ],
    crons: [{ path: '/api/send-reminders', schedule: '0 5 * * *' }],
  }, null, 2),
);
