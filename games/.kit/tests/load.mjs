// load.mjs: load kit files into a fresh sandbox for a test, as a page loads them.
//
// The kit files are plain scripts that add to globalThis.Kit. Each call
// gives a new sandbox, so that one test cannot change another. `globals` are
// the page parts that a file needs (for example requestAnimationFrame).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAMES = join(KIT, '..');

/** Load `files` (names in games/.kit/, or paths from games/) and return the sandbox. */
export function load(files, globals = {}) {
  const sandbox = vm.createContext({ console, ...globals });
  for (const file of files) {
    const path = file.includes('/') ? join(GAMES, file) : join(KIT, file);
    vm.runInContext(readFileSync(path, 'utf8'), sandbox, { filename: path });
  }
  return sandbox;
}

/** The step of the kit's loop, in seconds. */
export const STEP = 1 / 60;
