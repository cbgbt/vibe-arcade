// browser.mjs: find Playwright for the tools that need a browser (measure-audio, render-audio, smoke-games).
//
// Playwright is not a dependency of the repo. The tools look for it in
// PLAYWRIGHT_FROM (a folder whose node_modules has it), then where Node
// finds it. Every Chromium that a tool starts gets --password-store=basic,
// so that a test browser does not ask the desktop's keyring for a key.
import { createRequire } from 'node:module';
import { join } from 'node:path';

/** The arguments of every Chromium that a tool starts. */
export const CHROMIUM_ARGS = ['--autoplay-policy=no-user-gesture-required', '--password-store=basic'];

/** Return the Playwright module, or exit with what to install. `tool` names the script in the message. */
export async function loadPlaywright(tool) {
  const tries = [];
  if (process.env.PLAYWRIGHT_FROM) tries.push(() => createRequire(join(process.env.PLAYWRIGHT_FROM, 'x.js'))('playwright'));
  tries.push(async () => (await import('playwright')).default);
  tries.push(async () => (await import('playwright-core')).default);
  for (const attempt of tries) {
    try {
      const module = await attempt();
      if (module && module.chromium) return module;
    } catch { /* Try the next place. */ }
  }
  console.error(`${tool}: Playwright is missing. Install it outside the repo, for example:\n`
    + '  npm install --prefix ~/.cache/gamepi-tools playwright && ~/.cache/gamepi-tools/node_modules/.bin/playwright install chromium firefox\n'
    + `then run: PLAYWRIGHT_FROM=~/.cache/gamepi-tools just ${tool}`);
  process.exit(2);
}
