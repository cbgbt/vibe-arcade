// The subagents and the power-up capsules of Bug Bash (powerups.js), and the capture rules they changed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBB, playBot } from './load.mjs';

const BB = loadBB();
const PU = BB.POWERUPS;
const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const IDLE = { x: 0, fire: false };
const FIRE = { x: 0, fire: true };
const has = (type) => (events) => events.some((event) => event.type === type);

function arena(players = [true, false]) {
  const game = BB.createGame({ players, rng: BB.seeded(1) });
  game.phase = 'play';
  game.waveIndex = game.waves.length;
  game.spawnQueue = [];
  game.diveTimer = -1e9;
  // One enemy far off in the corner keeps the stage going (with none, the stage would be clear).
  addEnemy(game, 'bug', { row: 0, column: 9 });
  return game;
}

function addEnemy(game, kind, fields = {}) {
  const enemy = {
    id: game.nextId++, kind, hp: BB.KINDS[kind].hp, row: kind === 'boss' ? 0 : 3, column: 4, wave: 1,
    x: 160, y: 60, angle: -90, state: 'form', path: [[0, 0]], pi: 0, t: 0, vx: 0, vy: 0,
    leader: null, escorts: [], escortsShot: 0, shotsLeft: 0, shotTimer: 0, targetX: 160, beam: null, side: 1, ...fields,
  };
  game.enemies.push(enemy);
  return enemy;
}

function stepUntil(game, inputs, until, max = 600) {
  const all = [];
  for (let i = 0; i < max; i++) {
    const events = BB.step(game, typeof inputs === 'function' ? inputs(i) : inputs);
    all.push(...events);
    if (until(events, game)) break;
  }
  return all;
}

/** Drop a capsule of `kind` right over player `index`'s ship and step until it is taken. */
function pickUp(game, kind, index = 0) {
  const ship = game.ships[index];
  game.capsule = { x: BB.shownX(ship), y: BB.SHIP.y - 12, kind };
  const events = stepUntil(game, game.ships.map(() => IDLE), has('pickup'), 120);
  const event = events.find((e) => e.type === 'pickup');
  assert.ok(event, `${kind} taken`);
  return event;
}

test('every kind has a name, a line that fits the panel in 3 lines, a color, and no orange', () => {
  for (const kind of PU.ORDER) {
    const k = PU.KINDS[kind];
    assert.ok(k.name && k.line && /^#[0-9a-f]{6}$/.test(k.color), kind);
    assert.notEqual(k.color, BB.EFFECTS?.SHOT_COLORS?.fill ?? '#ff7a1a');
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(k.color.slice(i, i + 2), 16));
    assert.ok(!(r > 200 && g > 80 && g < 200 && b < 80), `${kind} is not orange`);
    assert.equal(PU.ICONS[kind].length, 5);
  }
  assert.equal(new Set(PU.ORDER.map((kind) => PU.KINDS[kind].color)).size, PU.ORDER.length);
});

test('SUBAGENTS adds the pair, and a second one replaces only the lost one', () => {
  const game = arena();
  const ship = game.ships[0];
  pickUp(game, 'subagents');
  assert.deepEqual([...ship.subs.map((sub) => sub.side)], [-1, 1]);
  ship.subs = ship.subs.filter((sub) => sub.side > 0);
  pickUp(game, 'subagents');
  assert.deepEqual([...ship.subs.map((sub) => sub.side)], [-1, 1]);
  // They follow with a lag: after a move, they are behind their places, and then catch up.
  for (let i = 0; i < 30; i++) BB.step(game, [{ x: 1, fire: false }]);
  const right = ship.subs.find((sub) => sub.side > 0);
  assert.ok(right.x < BB.shownX(ship) + PU.SUB.gap - 0.5, 'it lags');
  for (let i = 0; i < 60; i++) BB.step(game, [IDLE]);
  assert.ok(Math.abs(right.x - (BB.shownX(ship) + PU.SUB.gap)) < 0.5, 'it catches up');
});

// Changed on purpose (steering you can see): the old test asked for a gentle bend to an enemy 12 px off the
// line. Now an enemy 20-25 px beside the line is hit with a bend of 15 px or more, and one 40 px off is not.
test('STEERING curves a shot into an enemy 20-25 px beside its line, with a bend you can see', () => {
  const run = (power, offset, kind = 'bug', y = 60) => {
    const game = arena();
    const ship = game.ships[0];
    ship.x = 160;
    if (power) pickUp(game, 'steering');
    ship.x = 160;
    game.shots = [];
    const x0 = BB.shownX(ship);
    const enemy = addEnemy(game, kind, { x: x0 + offset, y, state: 'stay' });
    let bend = 0;
    const events = stepUntil(game, (i) => [i === 0 ? FIRE : IDLE], (ev, g) => {
      for (const shot of g.shots) if (!shot.small) bend = Math.max(bend, Math.abs(shot.x - x0));
      return ev.some((e) => e.type === 'kill') || !g.shots.length;
    }, 120);
    return { killed: events.some((e) => e.type === 'kill' && e.id === enemy.id), bend };
  };
  for (const offset of [20, 22, 25, -22]) {
    for (const [kind, y] of [['bug', 36], ['bug', 60], ['moth', 60]]) {
      assert.equal(run(false, offset, kind, y).killed, false, `no power, ${offset} px`);
      const steered = run(true, offset, kind, y);
      assert.equal(steered.killed, true, `${kind} at ${offset} px, y ${y}`);
      assert.ok(steered.bend >= 14, `a bend you can see: ${steered.bend} px`);
    }
  }
  // Far to the side, it does not reach: aiming still matters, and the shot does not turn toward it.
  for (const offset of [40, -45, 60]) {
    const far = run(true, offset);
    assert.equal(far.killed, false, `${offset} px`);
    assert.ok(far.bend < 2, `${far.bend}`);
  }
  // It never turns back down or crosses the field: at most maxVx sideways, about 20 degrees.
  assert.ok(PU.STEER.maxVx / BB.SHOT.speed < 0.4);
});

test('subagents\' shots steer too', () => {
  const game = arena();
  const ship = game.ships[0];
  PU.addSubagents(ship);
  for (let i = 0; i < 60; i++) BB.step(game, [IDLE]);
  pickUp(game, 'steering');
  game.shots = [];
  BB.step(game, [FIRE]);
  const small = game.shots.filter((shot) => shot.small);
  assert.ok(small.length >= 1 && small.every((shot) => shot.steer));
});

test('SPEC shots go through every enemy in their path', () => {
  const game = arena();
  const ship = game.ships[0];
  pickUp(game, 'spec');
  const x = BB.shownX(ship);
  for (const y of [40, 60, 80]) addEnemy(game, 'bug', { x, y, state: 'stay' });
  const events = stepUntil(game, (i) => [i === 0 ? FIRE : IDLE], () => !game.shots.length, 120);
  assert.equal(events.filter((e) => e.type === 'kill').length, 3);
});

test('AUTOPILOT: holding fire fires on its own, with up to 3 shots up', () => {
  const game = arena();
  const ship = game.ships[0];
  const held = (n) => { let shots = 0; for (let i = 0; i < n; i++) shots += BB.step(game, [{ x: 0, fire: i === 0, hold: true }]).filter((e) => e.type === 'shot').length; return shots; };
  assert.equal(held(30), 1, 'without it, holding fires once');
  game.shots = [];
  pickUp(game, 'autopilot');
  game.shots = [];
  assert.ok(held(30) >= 3);
  assert.ok(game.shots.filter((shot) => shot.owner === 0 && !shot.small).length <= PU.AUTO.perShip);
  assert.equal(ship.power.kind, 'autopilot');
});

test('the shot power-ups replace each other, last 8 s and then end with an event', () => {
  const game = arena();
  const ship = game.ships[0];
  pickUp(game, 'steering');
  const event = pickUp(game, 'spec');
  assert.equal(event.replaced, 'steering');
  assert.equal(ship.power.kind, 'spec');
  pickUp(game, 'guardrail');
  assert.equal(ship.power.kind, 'spec', 'a shield is kept beside it');
  assert.equal(ship.shield, true);
  const events = stepUntil(game, [IDLE], has('powerEnd'), 60 * 9);
  const end = events.find((e) => e.type === 'powerEnd');
  assert.equal(end.kind, 'spec');
  assert.equal(ship.power, null);
  assert.equal(ship.shield, true);
});

test('GUARDRAIL takes one hit, then the next hit costs the ship', () => {
  const game = arena();
  const ship = game.ships[0];
  pickUp(game, 'guardrail');
  game.enemyShots.push({ x: BB.shownX(ship), y: BB.SHIP.y - 10, vx: 0, vy: 120, kind: 'moth' });
  let events = stepUntil(game, [IDLE], has('shieldHit'), 30);
  assert.ok(events.some((e) => e.type === 'shieldHit' && e.by === 'moth'));
  assert.equal(ship.state, 'alive');
  assert.equal(ship.shield, false);
  stepUntil(game, [IDLE], () => !(ship.safe > 0), 120);
  game.enemyShots.push({ x: BB.shownX(ship), y: BB.SHIP.y - 10, vx: 0, vy: 120, kind: 'bug' });
  events = stepUntil(game, [IDLE], has('shipLost'), 30);
  assert.ok(events.some((e) => e.type === 'shipLost'));
});

test('UNDO clears every enemy shot at once', () => {
  const game = arena();
  for (let i = 0; i < 5; i++) game.enemyShots.push({ x: 80 + i * 30, y: 60, vx: 0, vy: 10, kind: 'bug' });
  const event = pickUp(game, 'undo');
  assert.equal(event.cleared.length, 5);
  assert.equal(game.enemyShots.length, 0);
});

test('a lost ship loses its subagents and its power-ups', () => {
  const game = arena();
  const ship = game.ships[0];
  pickUp(game, 'subagents');
  pickUp(game, 'steering');
  for (let i = 0; i < 60; i++) BB.step(game, [IDLE]);
  game.enemyShots.push({ x: BB.shownX(ship), y: BB.SHIP.y - 10, vx: 0, vy: 120, kind: 'bug' });
  stepUntil(game, [IDLE], has('shipLost'), 30);
  assert.equal(ship.subs.length, 0);
  assert.equal(ship.power, null);
});

test('drops: one capsule a normal stage, the first early, none in the bonus stage, one at a time', () => {
  const firsts = [];
  for (let seed = 1; seed <= 30; seed++) {
    const game = BB.createGame({ players: [true, false], rng: BB.seeded(seed), dropRng: BB.seeded(seed + 9) });
    assert.equal(game.dropAt.length, 1);
    firsts.push(game.dropAt[0]);
    let onScreen = 0;
    let drops = 0;
    const rng = BB.seeded(seed);
    for (let i = 0; i < 60 * 60 && game.phase !== 'over' && game.stage < 4; i++) {
      const events = BB.step(game, [BB.bot(game, 0, rng)]);
      for (const e of events) if (e.type === 'drop') { drops += 1; assert.equal(game.challenge, false); }
      onScreen = Math.max(onScreen, game.capsule ? 1 : 0);
    }
    assert.ok(drops >= 1, `seed ${seed}: a drop in stages 1-3`);
  }
  assert.ok(Math.max(...firsts) <= PU.DROP.firstStageOne[1]);
  const bonus = BB.createGame({ players: [true, false], rng: BB.seeded(2), stage: 3 });
  assert.equal(bonus.dropAt.length, 0);
});

test('drops have their own random: the enemies fly the same with or without other drops', () => {
  const run = (dropSeed) => {
    const game = BB.createGame({ players: [true, false], rng: BB.seeded(5), dropRng: BB.seeded(dropSeed) });
    const trace = [];
    for (let i = 0; i < 60 * 4; i++) { BB.step(game, [IDLE]); trace.push(game.enemies.map((e) => e.x.toFixed(2)).join()); }
    return trace.join('|');
  };
  assert.equal(run(1), run(2));
});

test('two players: whoever touches the capsule takes it', () => {
  const game = arena([true, true]);
  const event = pickUp(game, 'guardrail', 1);
  assert.equal(event.player, 1);
  assert.equal(game.ships[1].shield, true);
  assert.equal(game.ships[0].shield, false);
});

test('a capsule falls slowly and is lost at the bottom', () => {
  let count = 0;
  const g2 = arena();
  g2.ships[0].x = 80;
  g2.capsule = { x: 220, y: 40, kind: 'spec' };
  while (g2.capsule && count < 600) { BB.step(g2, [IDLE]); count += 1; }
  assert.ok(count / 60 > 5, `it falls for ${count / 60} s`);
  assert.equal(g2.capsule, null);
});

function capture(game, index) {
  const ship = game.ships[index];
  const boss = addEnemy(game, 'boss', { state: 'beam', x: ship.x, y: BB.BEAM.y, beam: { t: BB.BEAM.grow + 0.1, caught: null }, angle: 90 });
  stepUntil(game, game.ships.map(() => IDLE), has('captured'), 5);
  return boss;
}

test('a capture of the last ship in 1 player: the game ends (no one is left to free it)', () => {
  const game = arena();
  game.ships[0].reserve = 0;
  capture(game, 0);
  assert.equal(game.ships[0].state, 'out');
  const events = stepUntil(game, [IDLE], has('gameOver'), 300);
  assert.ok(events.some((e) => e.type === 'gameOver'));
});

test('a capture of the last ship in 2 players: the other player frees it, and its owner is back in', () => {
  const game = arena([true, true]);
  game.ships[0].reserve = 0;
  const boss = capture(game, 0);
  assert.equal(game.ships[0].state, 'out');
  stepUntil(game, [IDLE, IDLE], () => boss.state === 'form', 600);
  boss.hp = 1;
  const events = stepUntil(game, () => { game.ships[1].x = boss.x; return [IDLE, FIRE]; }, has('shipBack'), 900);
  assert.ok(events.some((e) => e.type === 'shipBack' && e.player === 0 && e.back));
  stepUntil(game, [IDLE, IDLE], () => game.ships[0].state === 'alive', 600);
  assert.equal(game.ships[0].state, 'alive');
});

test('a freed ship whose owner already has both subagents goes back to the reserve', () => {
  const game = arena();
  const boss = capture(game, 0);
  stepUntil(game, [IDLE], () => boss.state === 'form' && game.ships[0].state === 'alive', 900);
  PU.addSubagents(game.ships[0], game.ships[0].x, PU.SUB.y);
  const reserve = game.ships[0].reserve;
  boss.hp = 1;
  game.ships[0].x = boss.x;
  const events = stepUntil(game, () => { game.ships[0].x = boss.x; return [FIRE]; }, has('shipBack'), 900);
  assert.ok(events.some((e) => e.type === 'shipBack' && !e.back));
  assert.equal(game.ships[0].reserve, reserve + 1);
});

test('the same seed gives the same run, with the capsules', () => {
  const run = (players) => {
    const game = BB.createGame({ players, rng: BB.seeded(42), dropRng: BB.seeded(43) });
    const { counts, steps } = playBot(BB, game, 42, 60 * 90);
    return JSON.stringify({ counts, steps, stage: game.stage, scores: game.ships.map((ship) => ship.score) });
  };
  for (const players of [[true, false], [true, true]]) {
    const a = run(players);
    assert.equal(a, run(players));
    assert.ok(JSON.parse(a).counts.pickup >= 1, 'the bot takes a capsule');
  }
});

test('the preview is only in the page with ?show=powerups, never in the demo', () => {
  const GAME_JS = readFileSync(join(DIR, 'game.js'), 'utf8');
  assert.match(GAME_JS, /const PU_PREVIEW = !Kit\.attract && params\.get\('show'\) === 'powerups';/);
  assert.match(GAME_JS, /if \(PU_PREVIEW\) \{\n\s+game\.noDrops = true;/);
});
