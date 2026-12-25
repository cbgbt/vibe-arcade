// bot.js: a simple player for the demo and the tests. It reads the game and
// returns the input of one player for this step: it keeps out of the way of
// shots, divers and beams, moves under an enemy and fires when one is above,
// and moves under a power-up capsule that falls close by.
// No drawing; Node loads it in the tests.
(() => {
  const BB = (globalThis.BugBash = globalThis.BugBash || {});

  // Bot skills, for the tests that measure the difficulty curve. `react`: steps
  // between two looks at the game (it keeps its last move in between); `aim`:
  // px of error in where it thinks an enemy is.
  const SKILL = { good: { react: 0, aim: 0 }, weak: { react: 8, aim: 5 } };

  /** How far ahead of `enemy` to aim: only a diver moves on its own (vx and vy are left over in other states). */
  function leadOf(enemy, shipY) {
    if (enemy.state !== 'dive' && enemy.state !== 'escort') return 0;
    return ((shipY - enemy.y) / (BB.SHOT.speed + Math.max(0, enemy.vy || 0))) * (enemy.vx || 0);
  }

  /** Return { x, fire } for player `index` in this step. `rng` gives the bot's own chance; `skill` is one of SKILL (good by default). */
  function bot(game, index, rng, skill = SKILL.good) {
    const ship = game.ships[index];
    if (!ship || ship.state !== 'alive') return { x: 0, fire: false };
    const memo = ship.bot || (ship.bot = { wait: 0, aim: 0, jitter: 0, look: 0, last: 0 });
    memo.wait = Math.max(0, memo.wait - 1);
    if (skill.react > 0) {
      memo.look -= 1;
      if (memo.look > 0) return { x: memo.last, fire: false };
      memo.look = skill.react;
      memo.aim = (rng() - 0.5) * 2 * skill.aim;
    }
    if (rng() < 0.01) memo.jitter = (rng() - 0.5) * 30;
    const { SHIP, FIELD } = BB;
    const half = SHIP.width / 2;
    const wide = ship.subs && ship.subs.length ? BB.POWERUPS.SUB.gap : 0;   // Its subagents fire beside it.

    // Danger: the x of the nearest thing that will hit the ship soon.
    let danger = null;
    const consider = (x, y, reach, from = 100) => {
      if (y < from || y > SHIP.y + 6) return;
      const dx = x - ship.x;
      if (Math.abs(dx) < reach + half && (!danger || Math.abs(dx) < Math.abs(danger))) danger = dx;
    };
    game.enemyShots.forEach((shot) => consider(shot.x + shot.vx * ((SHIP.y - shot.y) / shot.vy), shot.y, 6));
    game.enemies.forEach((enemy) => { if (enemy.state !== 'form') consider(enemy.x + (enemy.vx || 0) * 0.15, enemy.y, 9, 128); });
    if (!(ship.subs && ship.subs.length)) {
      game.enemies.forEach((enemy) => {
        if (enemy.state === 'beam' || enemy.state === 'toBeam') {
          const dx = enemy.x - ship.x;
          if (Math.abs(dx) < 26 && (!danger || Math.abs(dx) < Math.abs(danger))) danger = dx;
        }
      });
    }
    let x = 0;
    if (danger !== null) {
      // Move away; at a wall, go the other way.
      x = danger > 0 ? -1 : 1;
      if ((x < 0 && ship.x - half <= FIELD.left + 1) || (x > 0 && ship.x + half >= FIELD.right - 1)) x = -x;
    } else {
      let target = null;
      // Go under an enemy that is high up (a diver low down is a danger, not a target), and lead it.
      for (const enemy of game.enemies) {
        if (enemy.y > 115) continue;
        const lead = leadOf(enemy, BB.SHIP.y);
        const score = Math.abs(enemy.x + lead - ship.x);
        if (!target || score < target.score) target = { score, x: enemy.x + lead };
      }
      let want = target ? target.x + memo.jitter * 0.2 : FIELD.center + memo.jitter;
      // A capsule close by and low: go under it (simple catching).
      const capsule = game.capsule;
      if (capsule && capsule.y > 110 && Math.abs(capsule.x - ship.x) < 40) want = capsule.x;
      if (want > ship.x + 2) x = 1;
      else if (want < ship.x - 2) x = -1;
    }
    // Fire when an enemy is above, but not when the captive is in the line of fire.
    // Lead a moving enemy: aim where it will be when the shot gets there.
    const above = game.enemies.some((enemy) => {
      const lead = leadOf(enemy, SHIP.y) + memo.aim;
      return Math.abs(enemy.x + lead - ship.x) < 6 + wide && enemy.y < SHIP.y - 10;
    });
    // Shots pass through a captive ship, so the bot fires at its captor too.
    let fire = false;
    if (above && memo.wait === 0) {
      fire = true;
      memo.wait = 6 + Math.floor(rng() * 6);
    }
    memo.last = x;
    return { x, fire };
  }

  BB.bot = bot;
  BB.BOT_SKILL = SKILL;
})();
