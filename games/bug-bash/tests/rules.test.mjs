// The rules of Bug Bash: shots, hits, scores, the beam and the rescue, the
// bonus stage, stages, two players, and the same run from the same seed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBB, playBot } from './load.mjs';

const BB = loadBB();
const FIRE = { x: 0, fire: true };
const IDLE = { x: 0, fire: false };

/** A game in play with no waves left to come and no enemies: the tests put the enemies in. */
function arena(players = [true, false]) {
  const game = BB.createGame({ players, rng: BB.seeded(1) });
  game.phase = 'play';
  game.waveIndex = game.waves.length;
  game.spawnQueue = [];
  game.diveTimer = -1e9;   // No dives of their own: each test moves its enemies.
  return game;
}

/** Put an enemy of `kind` into the game. `fields` sets its state and place. */
function addEnemy(game, kind, fields = {}) {
  const enemy = {
    id: game.nextId++, kind, hp: BB.KINDS[kind].hp, row: kind === 'boss' ? 0 : kind === 'moth' ? 1 : 3, column: 4, wave: 1,
    x: 160, y: 60, angle: -90, state: 'form', path: [[0, 0]], pi: 0, t: 0, vx: 0, vy: 0,
    leader: null, escorts: [], escortsShot: 0, shotsLeft: 0, shotTimer: 0, targetX: 160, beam: null, side: 1, ...fields,
  };
  game.enemies.push(enemy);
  return enemy;
}

/** Step until `until(events, game)` is true (or `max` steps); return all the events. */
function stepUntil(game, inputs, until, max = 600) {
  const all = [];
  for (let i = 0; i < max; i++) {
    const events = BB.step(game, typeof inputs === 'function' ? inputs(i) : inputs);
    all.push(...events);
    if (until(events, game)) break;
  }
  return all;
}

const has = (type) => (events) => events.some((event) => event.type === type);
const giveSubs = (ship) => BB.POWERUPS.addSubagents(ship, ship.x, BB.POWERUPS.SUB.y);

// Changed on purpose: the dual fighter is gone; subagents add a small shot each to a volley.
test('a ship has at most 2 shots on the screen; with subagents a volley is 3 shots', () => {
  const game = BB.createGame({ players: [true, false], rng: BB.seeded(1) });
  for (let i = 0; i < 10; i++) BB.step(game, [FIRE]);
  assert.equal(game.shots.length, 2);
  assert.equal(game.ships[0].shotsFired, 2);
  game.shots = [];
  giveSubs(game.ships[0]);
  for (let i = 0; i < 10; i++) BB.step(game, [FIRE]);
  assert.equal(game.shots.length, 6);
  assert.equal(game.shots.filter((shot) => shot.small).length, 4);
});

test('a press a little before a shot is free still fires (input buffer)', () => {
  const game = BB.createGame({ players: [true, false], rng: BB.seeded(1) });
  BB.step(game, [FIRE]);
  BB.step(game, [IDLE]);
  BB.step(game, [FIRE]);   // The second shot: 2 on the screen now.
  BB.step(game, [FIRE]);   // A third press waits in the buffer...
  const before = game.ships[0].shotsFired;
  stepUntil(game, [IDLE], () => game.ships[0].shotsFired > before, 60);
  assert.equal(game.ships[0].shotsFired, 2, 'the buffer is only 100 ms: a press long before is dropped');
});

test('the top rank takes two hits; the others one', () => {
  const game = arena();
  const boss = addEnemy(game, 'boss', { state: 'form' });
  const fireAt = () => { game.ships[0].x = boss.x; return [FIRE]; };
  const first = stepUntil(game, fireAt, has('damage'));
  assert.ok(first.some((event) => event.type === 'damage'));
  assert.equal(boss.hp, 1);
  assert.ok(game.enemies.includes(boss));
  const second = stepUntil(game, fireAt, has('kill'));
  const kill = second.find((event) => event.type === 'kill');
  assert.equal(kill.kind, 'boss');
  assert.equal(kill.points, 150);
  assert.equal(game.ships[0].hits, 2);

  const bug = addEnemy(game, 'bug', { row: 3 });
  const events = stepUntil(game, () => { game.ships[0].x = bug.x; return [FIRE]; }, has('kill'));
  assert.equal(events.filter((event) => event.type === 'damage').length, 0);
});

test('a diving enemy scores more than one in the formation', () => {
  const scores = {};
  for (const [kind, state] of [['bug', 'form'], ['bug', 'dive'], ['moth', 'form'], ['moth', 'dive'], ['boss', 'dive']]) {
    const game = arena();
    const enemy = addEnemy(game, kind, { state, x: 150, y: state === 'dive' ? 70 : 60, targetX: 150 });
    if (kind === 'boss') enemy.hp = 1;
    const events = stepUntil(game, () => { game.ships[0].x = enemy.x; return [FIRE]; }, has('kill'));
    scores[`${kind} ${state}`] = events.find((event) => event.type === 'kill').points;
  }
  assert.deepEqual(scores, { 'bug form': 50, 'bug dive': 100, 'moth form': 80, 'moth dive': 160, 'boss dive': 400 });
});

test('the score steps give extra ships', () => {
  const game = arena();
  game.ships[0].score = 19990;
  const bug = addEnemy(game, 'bug');
  const events = stepUntil(game, () => { game.ships[0].x = bug.x; return [FIRE]; }, has('kill'));
  assert.ok(events.some((event) => event.type === 'extraLife'));
  assert.equal(game.ships[0].reserve, 3);
  assert.equal(game.ships[0].nextExtra, 70000);
});

/** A boss with its beam out over player `index`'s ship; step until the ship is caught and held. */
function captureShip(game, index = 0) {
  const ship = game.ships[index];
  const boss = addEnemy(game, 'boss', { state: 'beam', x: ship.x, y: BB.BEAM.y, beam: { t: BB.BEAM.grow + 0.1, caught: null }, angle: 90 });
  const events = stepUntil(game, game.ships.map(() => IDLE), has('captured'), 5);
  assert.ok(events.some((event) => event.type === 'captured' && event.player === index));
  return boss;
}

test('the beam captures a ship: the player loses that ship, and the captive goes up with its captor', () => {
  const game = arena();
  const boss = captureShip(game);
  assert.equal(game.ships[0].state, 'waiting');
  assert.equal(game.ships[0].reserve, 1);
  assert.equal(game.captive.state, 'pulled');
  const events = stepUntil(game, [IDLE], has('held'));
  assert.ok(events.some((event) => event.type === 'held'));
  assert.equal(boss.captive, game.captive);
  stepUntil(game, [IDLE], () => boss.state === 'form');
  assert.equal(game.captive.state, 'held');
  assert.ok(Math.abs(game.captive.y - (boss.y - BB.CAPTIVE_OFFSET)) < 0.01);
});

test('a ship with subagents is not caught by the beam', () => {
  const game = arena();
  giveSubs(game.ships[0]);
  const boss = addEnemy(game, 'boss', { state: 'beam', x: game.ships[0].x, y: BB.BEAM.y, beam: { t: BB.BEAM.grow + 0.1, caught: null } });
  const events = stepUntil(game, [IDLE], () => boss.state !== 'beam', 400);
  assert.ok(!events.some((event) => event.type === 'captured'));
  assert.equal(game.ships[0].state, 'alive');
});

test('shooting the captor while it dives frees the captive: it flies home and turns into the pair of subagents', () => {
  const game = arena();
  const boss = captureShip(game);
  stepUntil(game, [IDLE], () => boss.state === 'form');
  stepUntil(game, [IDLE], () => game.ships[0].state === 'alive');
  // The captor dives, straight down over the ship.
  Object.assign(boss, { state: 'dive', x: game.ships[0].x, y: 70, vx: 0, targetX: game.ships[0].x });
  let events = stepUntil(game, () => { game.ships[0].x = boss.x; return [FIRE]; }, has('kill'));
  assert.ok(events.some((event) => event.type === 'freed' && event.player === 0));
  events = stepUntil(game, [IDLE], has('subagents'));
  assert.ok(events.some((event) => event.type === 'subagents' && event.from === 'freed'));
  assert.equal(game.ships[0].subs.length, 2);
  assert.equal(game.captive, null);
  game.shots = [];
  BB.step(game, [FIRE]);
  assert.equal(game.shots.length, 3);
});

test('a hit on a subagent costs only that subagent: the ship and the other fly on', () => {
  const game = arena();
  const ship = game.ships[0];
  ship.x = 160;
  giveSubs(ship);
  for (let i = 0; i < 60; i++) BB.step(game, [IDLE]);   // They settle beside the ship.
  const left = ship.subs.find((sub) => sub.side < 0);
  game.enemyShots.push({ x: left.x, y: BB.SHIP.y - 10, vx: 0, vy: 120, kind: 'bug' });
  const events = stepUntil(game, [IDLE], has('subLost'), 30);
  assert.ok(events.some((event) => event.type === 'subLost' && event.side === -1 && event.left === 1 && event.by === 'bug'));
  assert.deepEqual([...ship.subs.map((sub) => sub.side)], [1]);
  assert.equal(ship.state, 'alive');
  assert.equal(ship.reserve, 2);
});

// Changed on purpose: shots pass through a captive now (they destroyed it before).
test('shots pass through the captured ship and hit its captor, which frees it', () => {
  const game = arena([true, true]);
  captureShip(game, 0);
  // Player 2 shoots up into the ship while the beam pulls it: the shots go through it to the captor above.
  const events = stepUntil(game, () => {
    const up = game.captive && game.captive.state === 'pulled' && game.captive.y < 140;
    if (up) game.ships[1].x = game.captive.x;
    return [IDLE, up ? FIRE : IDLE];
  }, has('freed'), 300);
  assert.ok(!events.some((event) => event.type === 'captiveLost'));
  assert.ok(events.some((event) => event.type === 'damage'));
  assert.ok(events.some((event) => event.type === 'freed' && event.player === 1 && event.owner === 0));
});

// Changed on purpose: a captor shot in the formation frees its captive too (it flew off and was lost before).
test('a captive whose captor is shot in the formation is freed and turns into the subagents', () => {
  const game = arena();
  const boss = captureShip(game);
  stepUntil(game, [IDLE], () => boss.state === 'form');
  stepUntil(game, [IDLE], () => game.ships[0].state === 'alive');
  boss.hp = 1;
  const events = stepUntil(game, () => { game.ships[0].x = boss.x; return [FIRE]; }, has('kill'));
  assert.ok(events.some((event) => event.type === 'freed' && event.owner === 0));
  stepUntil(game, [IDLE], () => !game.captive);
  assert.equal(game.ships[0].subs.length, 2);
});

test('the bonus stage: no enemy fire, a hit count, and the perfect bonus for all 40', () => {
  const game = BB.createGame({ players: [true, false], rng: BB.seeded(3), stage: 3 });
  assert.equal(game.challenge, true);
  let enemyShots = 0;
  const events = stepUntil(game, () => {
    // A perfect shooter: a shot under each enemy in each step.
    for (const enemy of game.enemies) if (enemy.y > 0 && enemy.y < 170) game.shots.push({ x: enemy.x, y: enemy.y + 3, owner: 0 });
    enemyShots += game.enemyShots.length;
    return [IDLE];
  }, has('results'), 60 * 120);
  assert.equal(enemyShots, 0);
  assert.ok(!events.some((event) => event.type === 'enemyShot' || event.type === 'dive' || event.type === 'beam'));
  assert.equal(game.results.hits, 40);
  assert.equal(game.results.perfect, true);
  assert.equal(game.results.bonus[0], BB.CHALLENGE.perfect);
  // Then the next stage, a normal one.
  stepUntil(game, [IDLE], has('stage'), 60 * 10);
  assert.equal(game.stage, 4);
  assert.equal(game.challenge, false);
});

test('the bonus stage with misses pays 100 for each hit', () => {
  const game = BB.createGame({ players: [true, false], rng: BB.seeded(3), stage: 3 });
  let shotAt = 0;
  stepUntil(game, () => {
    for (const enemy of game.enemies) {
      if (shotAt < 10 && enemy.kind === 'bug' && enemy.y > 20 && !enemy.marked) { enemy.marked = true; shotAt += 1; game.shots.push({ x: enemy.x, y: enemy.y + 3, owner: 0 }); }
    }
    return [IDLE];
  }, has('results'), 60 * 120);
  assert.equal(game.results.perfect, false);
  assert.equal(game.results.hits, 10);
  assert.equal(game.results.bonus[0], 1000);
});

test('the bonus stage is stage 3, then every 4th', () => {
  const stages = Array.from({ length: 20 }, (_, i) => i + 1).filter((stage) => BB.isChallenge(stage));
  assert.deepEqual(stages, [3, 7, 11, 15, 19]);
});

test('a stage ends when all its enemies are gone, and the next one starts', () => {
  const game = arena();
  addEnemy(game, 'bug');
  const bug = game.enemies[0];
  const events = stepUntil(game, () => { game.ships[0].x = bug.x; return [FIRE]; }, has('stage'), 600);
  const types = events.map((event) => event.type);
  assert.ok(types.indexOf('kill') < types.indexOf('clear') && types.indexOf('clear') < types.indexOf('stage'));
  assert.equal(game.stage, 2);
  assert.equal(game.phase, 'intro');
  assert.equal(game.enemies.length, 0);
  stepUntil(game, [IDLE], () => game.phase === 'play');
  stepUntil(game, [IDLE], () => game.enemies.length > 0);
  assert.ok(game.enemies.length > 0);
});

test('one player is out and the other plays on; the game ends when both are out', () => {
  const game = arena([true, true]);
  game.ships[0].reserve = 0;
  game.enemyShots.push({ x: game.ships[0].x, y: BB.SHIP.y - 10, vx: 0, vy: 120 });
  const events = stepUntil(game, [IDLE, IDLE], has('playerOut'), 30);
  assert.ok(events.some((event) => event.type === 'playerOut' && event.player === 0));
  stepUntil(game, [IDLE, { x: 1, fire: true }], () => false, 300);
  assert.equal(game.phase === 'over', false);
  assert.equal(game.ships[1].state, 'alive');
  assert.ok(game.ships[1].shotsFired > 0);
  game.ships[1].reserve = 0;
  game.enemyShots.push({ x: game.ships[1].x, y: BB.SHIP.y - 10, vx: 0, vy: 120 });
  const end = stepUntil(game, [IDLE, IDLE], has('gameOver'), 300);
  assert.ok(end.some((event) => event.type === 'gameOver'));
  assert.equal(game.phase, 'over');
  const stats = BB.stats(game.ships[1]);
  assert.equal(stats.shots, game.ships[1].shotsFired);
});

// Changed on purpose: a freed ship goes home to its owner (it joined the one who shot before).
test('the other player can free a captive, and it goes home to its owner', () => {
  const game = arena([true, true]);
  const boss = captureShip(game, 0);
  stepUntil(game, [IDLE, IDLE], () => boss.state === 'form');
  Object.assign(boss, { state: 'dive', x: 200, y: 70, vx: 0, targetX: 200 });
  game.ships[1].x = 200;
  const events = stepUntil(game, () => { game.ships[1].x = boss.x; return [IDLE, FIRE]; }, (ev) => ev.some((e) => e.type === 'subagents' || e.type === 'shipBack'), 900);
  assert.ok(events.some((event) => event.type === 'freed' && event.player === 1 && event.owner === 0));
  assert.ok(events.some((event) => (event.type === 'subagents' || event.type === 'shipBack') && event.player === 0));
  assert.equal(game.ships[1].subs.length, 0);
});

test('the same seed gives the same run', () => {
  const run = () => {
    const game = BB.createGame({ players: [true, true], rng: BB.seeded(42) });
    const { counts, steps } = playBot(BB, game, 42, 60 * 60);
    return JSON.stringify({ counts, steps, stage: game.stage, scores: game.ships.map((ship) => ship.score), x: game.ships.map((ship) => ship.x) });
  };
  assert.equal(run(), run());
  const other = BB.createGame({ players: [true, true], rng: BB.seeded(43) });
  const { steps } = playBot(BB, other, 43, 60 * 60);
  assert.notEqual(JSON.stringify({ steps, x: other.ships.map((ship) => ship.x) }), JSON.stringify({ steps: JSON.parse(run()).steps, x: JSON.parse(run()).x }));
});

test('two ships pass through each other, with and without subagents', () => {
  const game = BB.createGame({ players: [true, true], rng: BB.seeded(1) });
  game.phase = 'play';
  const [a, b] = game.ships;
  const start = b.x - a.x;
  for (let i = 0; i < 200; i++) BB.step(game, [{ x: 1, fire: false }, { x: -1, fire: false }]);
  assert.ok(a.x > b.x, `they crossed: ${a.x} ${b.x}, ${start} apart before`);
  giveSubs(b);
  for (let i = 0; i < 200; i++) BB.step(game, [{ x: -1, fire: false }, { x: 1, fire: false }]);
  assert.ok(a.x < b.x, `a ship with subagents too: ${a.x} ${b.x}`);
});

test('with the ships on top of each other, one shot or one crash takes one ship, and a beam the nearer one', () => {
  const stack = () => {
    const game = BB.createGame({ players: [true, true], rng: BB.seeded(1) });
    game.phase = 'play'; game.waveIndex = game.waves.length; game.spawnQueue = []; game.diveTimer = -1e9;
    game.ships.forEach((s) => { s.safe = 0; });
    game.ships[0].x = 150; game.ships[1].x = 152;
    return game;
  };
  let game = stack();
  game.enemyShots.push({ x: 151, y: BB.SHIP.y - 8, vx: 0, vy: 120, kind: 'bug' });
  let lost = stepUntil(game, [IDLE, IDLE], () => false, 20).filter((e) => e.type === 'shipLost');
  assert.equal(lost.length, 1);
  game = stack();
  addEnemy(game, 'moth', { x: 151, y: BB.SHIP.y, state: 'dive' });
  lost = BB.step(game, [IDLE, IDLE]).filter((e) => e.type === 'shipLost');
  assert.equal(lost.length, 1);
  for (const [bx, want] of [[149, 0], [153, 1]]) {
    game = stack();
    addEnemy(game, 'boss', { x: bx, y: 90, state: 'beam', beam: { t: BB.BEAM.grow + 0.1, caught: null } });
    const cap = BB.step(game, [IDLE, IDLE]).find((e) => e.type === 'captured');
    assert.equal(cap.player, want, `beam at ${bx}`);
  }
});

// ------------------------------------------------------------- difficulty

/** A sum of the pressures of a stage, for comparing two stages: bigger is harder. */
function pressure(stage, players = 1) {
  const d = BB.difficulty(stage, players);
  return d.speed + 1 / d.diveEvery + d.maxDivers / 2 + d.shots / 2 + d.shotSpeed / 100 + d.entryFire * 4 + d.breakOff * 4;
}

const sprints = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((s) => !BB.isChallenge(s));

test('stage 1 teaches: slow, few divers, one shot a dive, no fly-in fire, for one or two players', () => {
  for (const players of [1, 2]) {
    const d = BB.difficulty(1, players);
    assert.equal(d.entryFire, 0);
    assert.equal(d.breakOff, 0);
    assert.equal(d.shots, 1);
    assert.ok(d.maxDivers <= 2 && d.speed <= 0.9 && d.diveEvery >= 1.8 && d.shotSpeed <= 100, JSON.stringify(d));
  }
  // In play: no enemy fires while the formation fills.
  for (let seed = 1; seed <= 6; seed++) {
    const game = BB.createGame({ players: [true, false], rng: BB.seeded(seed) });
    game.ships[0].reserve = 50;
    const rng = BB.seeded(seed + 99);
    while (game.stage === 1 && game.time < 60) {
      const events = BB.step(game, [BB.bot(game, 0, rng)]);
      if (!game.settled) assert.ok(!events.some((e) => e.type === 'enemyShot'), `seed ${seed}: a shot during the stage 1 fly-in`);
    }
  }
});

test('stage 2 adds fly-in fire, and one new pressure comes at a time after it', () => {
  assert.ok(BB.difficulty(2).entryFire > 0);
  assert.equal(BB.difficulty(2).breakOff, 0);
  const firstStage = (key) => sprints(1, 40).find((s) => BB.difficulty(s)[key] > 0);
  assert.equal(firstStage('entryFire'), 2);
  assert.ok(firstStage('breakOff') > 4, 'break-off divers come after the first bonus stage');
});

test('pressure rises across each group, dips after the bonus stage, and each group starts harder than the last', () => {
  for (const players of [1, 2]) {
    for (let start = 4; start <= 60; start += 4) {
      const [a, b, c] = [start, start + 1, start + 2];
      assert.ok(pressure(a, players) < pressure(b, players) && pressure(b, players) < pressure(c, players) || BB.stageLevel(c, players) >= 3.8 && pressure(a, players) <= pressure(c, players),
        `stages ${a}-${c} rise (${players}p)`);
      if (a === 4) assert.ok(pressure(4, players) > pressure(2, players) + 0.3, 'stage 4 is clearly harder than stage 2');
      else assert.ok(BB.stageLevel(a, players) < BB.stageLevel(a - 2, players), `stage ${a} starts below the peak before the bonus stage ${a - 1}`);
      assert.ok(BB.stageLevel(a, players) > BB.stageLevel(start === 4 ? 1 : a - 4, players), `stage ${a} starts harder than the last group`);
    }
  }
});

test('stages 1 to 6 each bring a change a player can name, and faster dives', () => {
  const d = Object.fromEntries([1, 2, 4, 5, 6, 8].map((s) => [s, BB.difficulty(s)]));
  assert.ok(d[1].entryFire === 0 && d[2].entryFire > 0, 'stage 2: fire during the fly-in');
  assert.ok(d[1].maxDivers === 1 && d[2].maxDivers === 1 && d[4].maxDivers === 2 && d[5].maxDivers === 3, 'one more diver at a time on each of stages 4 and 5');
  assert.ok(d[4].breakOff === 0 && d[5].breakOff > 0, 'stage 5: divers that break off the fly-in');
  assert.ok(d[6].maxDivers === 4, 'stage 6: a fourth diver');
  // The 2nd shot of a dive comes in over stages 2 to 6 (the fraction is a chance), not all at once on stage 6.
  const shotsPerDive = (x) => x.shots + x.extraShot;
  // Stage 2 has its new threats already (the beam and fly-in fire): the 2nd shot starts at stage 4.
  assert.equal(d[2].extraShot, 0);
  [4, 5, 6].forEach((s, i) => assert.ok(shotsPerDive(d[s]) > shotsPerDive(d[[2, 4, 5][i]]), `stage ${s}: more shots a dive`));
  assert.ok(shotsPerDive(d[6]) - shotsPerDive(d[5]) < 0.5, 'no jump of a whole shot from stage 5 to 6');
  const order = [1, 2, 4, 5, 6];
  order.slice(1).forEach((s, i) => {
    const p = order[i];
    assert.ok(d[s].diveEvery < d[p].diveEvery, `stage ${s} dives more often than ${p}`);
    assert.ok(d[s].speed >= d[p].speed + 0.04, `stage ${s} flies faster than ${p}`);
  });
  assert.ok(pressure(8) > pressure(4) + 0.5 && pressure(8) < pressure(6), 'stage 8: harder than 4, a breather after 6');
});

test('two players get a harder curve than one, from stage 2 on', () => {
  assert.equal(BB.stageLevel(1, 2), BB.stageLevel(1, 1));
  for (const s of sprints(2, 30)) assert.ok(BB.stageLevel(s, 2) > BB.stageLevel(s, 1));
});

test('stages 20 and 50 are finite, within the fair limits and harder than 10', () => {
  for (const stage of [20, 50]) {
    const d = BB.difficulty(stage);
    for (const v of Object.values(d)) assert.ok(Number.isFinite(v));
    assert.ok(pressure(stage) > pressure(10) + 0.5, `stage ${stage} is harder than 10`);
    assert.ok(d.speed <= 1.45 && d.diveEvery >= 0.55 && d.maxDivers <= 5 && d.shots <= 3 && d.shotSpeed <= 150);
  }
  assert.ok(pressure(50) >= pressure(20));
  // Playable: the bot (with many ships) clears each within the stage limit on most seeds.
  for (const stage of [20, 50]) {
    let cleared = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const game = BB.createGame({ players: [true, false], rng: BB.seeded(seed), stage });
      game.ships[0].reserve = 99;
      playBot(BB, game, seed, 90 * 60, (g) => g.stage !== stage);
      if (game.stage !== stage) cleared += 1;
    }
    assert.ok(cleared >= 4, `stage ${stage}: the bot cleared ${cleared} of 6`);
  }
});

test('a bonus stage has no enemy fire at any level', () => {
  for (const stage of [3, 19, 51]) {
    const game = BB.createGame({ players: [true, true], rng: BB.seeded(stage), stage });
    const { counts } = playBot(BB, game, stage, 60 * 60, (g) => g.stage !== stage);
    assert.equal(counts.enemyShot || 0, 0, `stage ${stage}`);
    assert.equal(counts.dive || 0, 0, `stage ${stage}`);
  }
});

test('fair: no fire from too low, a cap on shots, always a gap, and a fresh ship is not shot at once', () => {
  for (const players of [[true, false], [true, true]]) {
    for (const stage of [2, 8, 16, 30]) {
      const game = BB.createGame({ players, rng: BB.seeded(stage * 7), stage });
      game.ships.forEach((ship) => { ship.reserve = 99; });
      const rngs = players.map((_, i) => BB.seeded(stage + i));
      const respawned = [-99, -99];
      let steps = 0;
      while (game.stage === stage && steps < 60 * 60) {
        const before = game.enemyShots.length;
        const events = BB.step(game, players.map((_, i) => BB.bot(game, i, rngs[i])));
        steps += 1;
        for (const shot of game.enemyShots.slice(before)) assert.ok(shot.y <= BB.FAIR.lowestFireY + 4 + shot.vy * BB.DT, `a shot from y ${shot.y}`);
        assert.ok(game.enemyShots.length <= BB.FAIR.maxShots);
        // A gap a ship fits through, in the band of shots that can still reach the ship row.
        const xs = game.enemyShots.filter((s) => s.y > 100).map((s) => s.x).concat([BB.FIELD.left, BB.FIELD.right]).sort((a, b) => a - b);
        assert.ok(xs.some((x, i) => i > 0 && x - xs[i - 1] >= BB.SHIP.hitW + 4), 'a gap between enemy shots');
        for (const e of events) {
          if (e.type === 'respawn') respawned[e.player] = game.time;
          if (e.type === 'shipLost' && e.why === 'hit') assert.ok(game.time - respawned[e.player] > 0.5, `stage ${stage}: a ship hit ${(game.time - respawned[e.player]).toFixed(2)} s after it came in`);
        }
      }
    }
  }
  // A ship inside its grace time is not fired at.
  const game = arena();
  game.ships[0].safe = 1;
  const enemy = addEnemy(game, 'moth', { state: 'dive', x: game.ships[0].x, y: 80, shotsLeft: 3 });
  stepUntil(game, [IDLE], () => enemy.y > 110, 60);
  assert.equal(game.enemyShots.length, 0);
});

test('fair: a ship that moves away when a beam starts is not caught', () => {
  for (const dir of [-1, 1]) {
    const game = arena();
    const ship = game.ships[0];
    const boss = addEnemy(game, 'boss', { state: 'beam', x: ship.x, y: BB.BEAM.y, beam: { t: 0, caught: null } });
    const events = stepUntil(game, [{ x: dir, fire: false }], () => boss.state !== 'beam', 400);
    assert.ok(!events.some((event) => event.type === 'captured'), `moving ${dir}`);
  }
});

test('the same seed gives the same run at a late stage with all pressures on', () => {
  const run = () => {
    const game = BB.createGame({ players: [true, true], rng: BB.seeded(7), stage: 18 });
    const { counts, steps } = playBot(BB, game, 7, 60 * 40);
    return JSON.stringify({ counts, steps, scores: game.ships.map((ship) => ship.score), x: game.ships.map((ship) => ship.x) });
  };
  assert.equal(run(), run());
});
