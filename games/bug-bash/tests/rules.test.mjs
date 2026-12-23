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

test('a ship has at most 2 shots on the screen; a dual fighter fires 2 at a time', () => {
  const game = BB.createGame({ players: [true, false], rng: BB.seeded(1) });
  for (let i = 0; i < 10; i++) BB.step(game, [FIRE]);
  assert.equal(game.shots.length, 2);
  assert.equal(game.ships[0].shotsFired, 2);
  game.shots = [];
  game.ships[0].dual = true;
  for (let i = 0; i < 10; i++) BB.step(game, [FIRE]);
  assert.equal(game.shots.length, 4);
  assert.deepEqual([...new Set(game.shots.map((shot) => shot.x))].length, 2);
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

test('a dual fighter is not caught by the beam', () => {
  const game = arena();
  game.ships[0].dual = true;
  const boss = addEnemy(game, 'boss', { state: 'beam', x: game.ships[0].x, y: BB.BEAM.y, beam: { t: BB.BEAM.grow + 0.1, caught: null } });
  const events = stepUntil(game, [IDLE], () => boss.state !== 'beam', 400);
  assert.ok(!events.some((event) => event.type === 'captured'));
  assert.equal(game.ships[0].state, 'alive');
});

test('shooting the captor while it dives frees the captive: it joins as a dual fighter with double shots', () => {
  const game = arena();
  const boss = captureShip(game);
  stepUntil(game, [IDLE], () => boss.state === 'form');
  stepUntil(game, [IDLE], () => game.ships[0].state === 'alive');
  // The captor dives, straight down over the ship.
  Object.assign(boss, { state: 'dive', x: game.ships[0].x, y: 70, vx: 0, targetX: game.ships[0].x });
  let events = stepUntil(game, () => { game.ships[0].x = boss.x; return [FIRE]; }, has('kill'));
  assert.ok(events.some((event) => event.type === 'freed' && event.player === 0));
  events = stepUntil(game, [IDLE], has('dual'));
  assert.ok(events.some((event) => event.type === 'dual'));
  assert.equal(game.ships[0].dual, true);
  assert.equal(game.captive, null);
  game.shots = [];
  BB.step(game, [FIRE]);
  assert.equal(game.shots.length, 2);
});

test('a hit on a dual fighter costs only the half that is hit', () => {
  const game = arena();
  const ship = game.ships[0];
  ship.dual = true;
  ship.x = 160;
  game.enemyShots.push({ x: ship.x - 7, y: BB.SHIP.y - 10, vx: 0, vy: 120 });
  const events = stepUntil(game, [IDLE], has('halfLost'), 30);
  assert.ok(events.some((event) => event.type === 'halfLost'));
  assert.equal(ship.dual, false);
  assert.equal(ship.state, 'alive');
  assert.equal(ship.reserve, 2);
  assert.equal(ship.x, 167);
});

test('shooting the captured ship destroys it', () => {
  const game = arena([true, true]);
  captureShip(game, 0);
  // Player 2 shoots up into the ship while the beam pulls it.
  // Player 2 waits until the ship is well up in the beam, below its captor, and shoots up into it.
  const events = stepUntil(game, () => {
    const up = game.captive && game.captive.y < 140;
    if (up) game.ships[1].x = game.captive.x;
    return [IDLE, up ? FIRE : IDLE];
  }, has('captiveLost'), 300);
  assert.ok(events.some((event) => event.type === 'captiveLost' && event.owner === 0 && event.player === 1));
  assert.equal(game.captive, null);
});

test('a captive whose captor is shot in the formation flies off and is lost', () => {
  const game = arena();
  const boss = captureShip(game);
  stepUntil(game, [IDLE], () => boss.state === 'form');
  stepUntil(game, [IDLE], () => game.ships[0].state === 'alive');
  boss.hp = 1;
  const events = stepUntil(game, () => { game.ships[0].x = boss.x; return [FIRE]; }, has('kill'));
  assert.ok(events.some((event) => event.type === 'captiveLeaves'));
  stepUntil(game, [IDLE], () => !game.captive);
  assert.equal(game.ships[0].dual, false);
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

test('the other player can free a captive, and it joins the one who shot its captor', () => {
  const game = arena([true, true]);
  const boss = captureShip(game, 0);
  stepUntil(game, [IDLE, IDLE], () => boss.state === 'form');
  Object.assign(boss, { state: 'dive', x: 200, y: 70, vx: 0, targetX: 200 });
  game.ships[1].x = 200;
  const events = stepUntil(game, () => { game.ships[1].x = boss.x; return [IDLE, FIRE]; }, has('dual'), 600);
  assert.ok(events.some((event) => event.type === 'dual' && event.player === 1 && event.owner === 0));
  assert.equal(game.ships[1].partner, 0);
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

test('two ships on the row do not pass through each other', () => {
  const game = BB.createGame({ players: [true, true], rng: BB.seeded(1) });
  for (let i = 0; i < 120; i++) BB.step(game, [{ x: 1, fire: false }, { x: -1, fire: false }]);
  const [a, b] = game.ships;
  assert.ok(b.x - a.x >= BB.SHIP.width - 1e-9, `${a.x} ${b.x}`);
  b.dual = true;
  for (let i = 0; i < 120; i++) BB.step(game, [{ x: 1, fire: false }, { x: -1, fire: false }]);
  assert.ok(b.x - a.x >= BB.SHIP.width * 1.5 - 1e-9, `${a.x} ${b.x}`);
});
