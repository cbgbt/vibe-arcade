// load.mjs: load the pure modules of Kiro Bros (the rules, not the page) into one Node context.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Return the KB namespace with physics, stages, characters and fighter loaded. */
export function loadKB() {
  const context = vm.createContext({ Math, console });
  context.globalThis = context;
  for (const file of ['physics.js', 'stages.js', 'characters.js', 'fighter.js', 'moves-anim.js', 'props.js']) {
    vm.runInContext(readFileSync(join(DIR, file), 'utf8'), context, { filename: file });
  }
  return context.KB;
}

/** Make an input with the given stick and the buttons in `held`; `pressed` marks the ones that went down now. */
export function input(KB, x = 0, y = 0, held = [], pressed = []) {
  const inp = KB.neutralInput();
  inp.x = x;
  inp.y = y;
  held.forEach((b) => { inp.held[b] = true; });
  pressed.forEach((b) => { inp.pressed[b] = true; inp.held[b] = true; });
  return inp;
}

/** Run `frames` steps with the same inputs for both players (functions get the frame number). */
export function run(KB, world, frames, p1, p2 = null) {
  for (let i = 0; i < frames; i++) {
    const a = (typeof p1 === 'function' ? p1(i) : p1) || KB.neutralInput();
    const b = typeof p2 === 'function' ? p2(i) : p2;
    KB.stepWorld(world, [a, b || KB.neutralInput()]);
  }
}
