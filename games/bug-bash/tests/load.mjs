// load.mjs: load the rules and the bot of Bug Bash (no page) into one Node context.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Return the BugBash namespace with powerups.js, rules.js and bot.js loaded. */
export function loadBB() {
  const context = vm.createContext({ Math, console });
  context.globalThis = context;
  for (const file of ['powerups.js', 'rules.js', 'bot.js']) {
    vm.runInContext(readFileSync(join(DIR, file), 'utf8'), context, { filename: file });
  }
  return context.BugBash;
}

/** Play `game` with the bot for each player until `until(game)` or `maxSteps`; return the events seen, by type. */
export function playBot(BB, game, botSeed, maxSteps, until = () => false) {
  const rngs = game.ships.map((_, i) => BB.seeded(botSeed * 7 + i));
  const counts = {};
  let steps = 0;
  while (steps < maxSteps && game.phase !== 'over' && !until(game)) {
    const inputs = game.ships.map((ship, i) => BB.bot(game, i, rngs[i]));
    for (const event of BB.step(game, inputs)) counts[event.type] = (counts[event.type] || 0) + 1;
    steps += 1;
  }
  return { counts, steps };
}
