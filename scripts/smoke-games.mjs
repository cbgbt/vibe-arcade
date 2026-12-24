// Usage: node scripts/smoke-games.mjs [--browser chromium|firefox] [GAME ...]
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHROMIUM_ARGS, loadPlaywright } from './browser.mjs';
import { checkMenu, collectPageErrors } from './smoke-menu.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROUND_MODES = { 'moon-volley': ['rally', 'point'], 'rooftop-dash': ['run'], 'paint-panic': ['play'], 'kiro-bros': ['fight'], 'bug-bash': ['play'] };
// Games with their own title and select screens instead of the kit lobby: the keys that reach the round.
const JOIN_KEYS = { 'kiro-bros': ['KeyJ', 'KeyJ', 'Numpad1'], 'bug-bash': ['Enter'] };   // Kiro Bros: title, Player 1 picks, Player 2 picks. Bug Bash: the 2-player key, then its key screen starts by itself.
const ROUND_TIMEOUT = 15000;    // ms from the join to the round: the lobby (3 s) and the count.
const args = process.argv.slice(2);
const browserArg = args.indexOf('--browser');
const browsers = browserArg >= 0 ? [args[browserArg + 1]] : ['chromium', 'firefox'];
const only = args.filter((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--browser');
const games = readdirSync(join(REPO, 'games'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && existsSync(join(REPO, 'games', entry.name, 'index.html')))
  .map((entry) => entry.name)
  .filter((name) => !only.length || only.includes(name));

/** Return a free TCP port. */
function freePort() {
  return new Promise((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

const port = await freePort();
const state = mkdtempSync(join(tmpdir(), 'smoke-games-'));
const server = spawn('python3', [join(REPO, 'rootfs/opt/arcade/bin/arcade-server')], {
  env: { ...process.env, ARCADE_PORT: String(port), ARCADE_ROOT: join(REPO, 'rootfs/opt/arcade'), ARCADE_GAMES: join(REPO, 'games'),
    ARCADE_RUN: join(state, 'run'), ARCADE_STATE: join(state, 'state') },
  stdio: 'ignore',
});
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(`${base}/`)).ok) break; } catch { /* Not up yet. */ }
  await new Promise((resolve) => { setTimeout(resolve, 100); });
}

const playwright = await loadPlaywright('smoke');
let failures = 0;
for (const name of browsers) {
  const browser = await playwright[name].launch(name === 'chromium' ? { args: CHROMIUM_ARGS } : {});
  if (!only.length) {
    try {
      await checkMenu(browser, base);
      console.log(`${name.padEnd(8)} menu           ok   keyboard and cabinet controls`);
    } catch (error) {
      console.error(`${name.padEnd(8)} menu           FAIL  ${error.message}`);
      failures++;
    }
  }
  for (const game of games) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = collectPageErrors(page);
    const cached = [];   // Scripts that a browser may keep and serve stale after an edit (a stale render.js with a new game.js froze Kiro Bros).
    page.on('response', (res) => {
      if (res.url().endsWith('.js') && !/no-store/.test(res.headers()['cache-control'] || '')) cached.push(res.url());
    });
    await page.goto(`${base}/games/${game}/`);
    await page.waitForTimeout(800);
    let result;
    if (ROUND_MODES[game]) {
      if (JOIN_KEYS[game]) {
        for (const key of JOIN_KEYS[game]) {
          await page.keyboard.press(key);
          await page.waitForTimeout(150);
        }
      } else {
        await page.keyboard.press('KeyJ');
        await page.waitForFunction(() => lobby.joined[0] && !lobby.joined[1], null, { timeout: 1500 })
          .catch(() => errors.push('J did not join P1 alone'));
        await page.keyboard.press('Numpad1');
        await page.waitForFunction(() => lobby.joined[0] && lobby.joined[1], null, { timeout: 1500 })
          .catch(() => errors.push('Numpad 1 did not join P2'));
      }
      const started = Date.now();
      let mode = null;
      while (Date.now() - started < ROUND_TIMEOUT) {
        mode = await page.evaluate(() => mode).catch((error) => `(${error.message})`);
        if (ROUND_MODES[game].includes(mode)) break;
        await page.waitForTimeout(200);
      }
      const ok = ROUND_MODES[game].includes(mode);
      result = ok ? `round started in ${((Date.now() - started) / 1000).toFixed(1)} s` : `round did not start (mode ${mode})`;
      if (!ok) errors.push(result);
    } else {
      await page.keyboard.press('Digit8');     // The SONG button of the sound check.
      await page.waitForTimeout(500);
      const playing = await page.evaluate(() => Kit.music.playing);
      result = `sound check song: ${playing}`;
      if (playing !== 'check') errors.push(result);
    }
    if (cached.length) errors.push(`scripts served without Cache-Control: no-store: ${cached.join(', ')}`);
    const off = await page.evaluate(() => Kit.sound.off).catch(() => null);
    if (off) errors.push('the kit turned the sound off after an error');
    console.log(`${name.padEnd(8)} ${game.padEnd(14)} ${errors.length ? 'FAIL' : 'ok  '} ${result}${errors.length ? `\n  ${errors.join('\n  ')}` : ''}`);
    failures += errors.length ? 1 : 0;
    await page.close();
  }
  await browser.close();
}
server.kill();
console.log(failures ? `\n${failures} smoke checks failed.` : '\nAll games passed.');
process.exit(failures ? 1 : 0);
