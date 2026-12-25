// Two ships close together (TEST-RECHECK.md, Major 1 and Minor 1): they are shown SPREAD px apart, and the
// hits, the beam and their own shots use the place each is shown at. So the ship seen to be hit is the one
// lost, and the shown places move smoothly when the ships meet, cross and part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBB } from './load.mjs';

const BB = loadBB();
const { SHIP, FIELD, DT } = BB;
const IDLE = { x: 0, fire: false };
const STEP_MAX = SHIP.speed * DT + BB.SPREAD_EASE + 1e-9;   // The most a shown place moves in one step.

/** Two ships in play at x1 and x2 (no grace), with no enemies; steps idle until the spread has settled. */
function pair(x1, x2) {
  const game = BB.createGame({ players: [true, true], rng: BB.seeded(1) });
  game.phase = 'play';
  game.waveIndex = game.waves.length;
  game.spawnQueue = [];
  game.diveTimer = -1e9;
  // One enemy far off in the formation, so that the stage is not over.
  game.enemies = [enemy(game, 'bug', 70, 30, 'form')];
  game.ships[0].x = x1;
  game.ships[1].x = x2;
  for (let i = 0; i < 40; i++) BB.step(game, [IDLE, IDLE]);
  game.ships.forEach((ship) => { ship.safe = 0; });
  return game;
}

function enemy(game, kind, x, y, state) {
  return {
    id: game.nextId++, kind, hp: BB.KINDS[kind].hp, row: 0, column: 4, wave: 1, x, y, angle: 90, state,
    path: [[0, 0]], pi: 0, t: 0, vx: 0, vy: 0, leader: null, escorts: [], escortsShot: 0, shotsLeft: 0, shotTimer: 0, targetX: x,
    beam: null, side: 1,
  };
}

/** The ships a thing at x is seen to touch: its shown box (with `margin`) takes in x. */
function seenAt(game, xs, x, margin) {
  return game.ships.filter((ship, i) => Math.abs(x - xs[i]) <= SHIP.hitW / 2 + margin);
}

function lostOf(events) {
  return events.filter((e) => e.type === 'shipLost');
}

/**
 * Check one hit, with `xs` the places the ships were shown at: at most one ship lost, none when the thing is
 * seen to miss both, the one seen if only one, the nearer if both.
 */
function checkHit(game, xs, x, events, margin, label) {
  const seen = seenAt(game, xs, x, margin);
  const lost = lostOf(events);
  assert.ok(lost.length <= 1, `${label}: one ship at most`);
  if (seen.length === 0) assert.equal(lost.length, 0, `${label}: seen to miss both, takes neither`);
  else assert.equal(lost.length, 1, `${label}: seen to hit, takes one`);
  if (lost.length === 0) return;
  const ship = game.ships[lost[0].player];
  assert.ok(seen.includes(ship), `${label}: the ship lost is one the hit is seen on`);
  if (seen.length === 2) {
    const other = seen.find((s) => s !== ship);
    assert.ok(Math.abs(x - xs[ship.index]) <= Math.abs(x - xs[other.index]), `${label}: of two, the nearer`);
  }
  assert.equal(lost[0].x, xs[ship.index], `${label}: the burst and the label are at the ship lost`);
}

test('Major 1: both ships at 160, a shot at 165.5 passes through the right-hand ship (P2): P2 is lost', () => {
  const game = pair(160, 160);
  game.enemyShots.push({ x: 165.5, y: SHIP.y - 4, vx: 0, vy: 120, kind: 'bug' });
  const lost = lostOf(BB.step(game, [IDLE, IDLE]));
  assert.deepEqual([...lost.map((e) => e.player)], [1]);
  assert.deepEqual([...game.ships.map((ship) => ship.state)], ['alive', 'waiting']);
});

test('a sweep of gaps 0 to 8 px, both sides, shots across both ships: the ship seen hit is the one lost', () => {
  let hits = 0;
  for (let gap = 0; gap <= 8; gap += 0.5) {
    for (const side of [1, -1]) {
      const probe = pair(160, 160 + side * gap);
      const xs = [...probe.ships.map((ship) => BB.shownX(ship))];
      for (let x = Math.min(...xs) - 9; x <= Math.max(...xs) + 9; x += 0.25) {
        const game = pair(160, 160 + side * gap);
        assert.deepEqual([...game.ships.map((ship) => BB.shownX(ship))], xs);
        game.enemyShots.push({ x, y: SHIP.y - 4, vx: 0, vy: 120, kind: 'bug' });
        const events = BB.step(game, [IDLE, IDLE]);
        checkHit(game, xs, x, events, 1, `shot gap ${gap} side ${side} x ${x}`);
        hits += lostOf(events).length;
      }
    }
  }
  assert.ok(hits > 500);
});

test('a sweep of gaps 0 to 8 px, both sides, divers crashing across both ships: the ship seen hit is the one lost', () => {
  for (const kind of ['moth', 'bug', 'boss']) {
    const margin = BB.KINDS[kind].w / 2 - 1;
    for (let gap = 0; gap <= 8; gap += 1) {
      for (const side of [1, -1]) {
        const probe = pair(160, 160 + side * gap);
        const xs = [...probe.ships.map((ship) => BB.shownX(ship))];
        for (let x = Math.min(...xs) - 15; x <= Math.max(...xs) + 15; x += 0.5) {
          const game = pair(160, 160 + side * gap);
          const diver = enemy(game, kind, x, SHIP.y, 'dive');
          game.enemies.push(diver);
          // The diver moves in its own step, before the hit test: test where it is when the hit is tested.
          const events = BB.step(game, [IDLE, IDLE]);
          const inRow = Math.abs(diver.y - SHIP.y) <= SHIP.hitH / 2 + BB.KINDS[kind].h / 2 - 1;
          assert.ok(inRow, 'the diver is still on the ships\' row');
          checkHit(game, xs, diver.x, events, margin, `${kind} gap ${gap} side ${side} x ${x}`);
        }
      }
    }
  }
});

test('the ships are shown SPREAD px apart at the same place, also while one blinks in its grace', () => {
  for (const safe of [0, 0.9]) {
    const game = pair(150, 150);
    game.ships[0].safe = safe;
    BB.step(game, [IDLE, IDLE]);
    const [a, b] = game.ships.map((ship) => BB.shownX(ship));
    assert.ok(Math.abs(Math.abs(a - b) - BB.SPREAD) < 1e-9, `${a} ${b}`);
    assert.ok(a < b, 'Player 1 on the left');
  }
});

test('no jump when the ships meet, cross, part, stop on top of each other or reach a wall; never past the edge', () => {
  const runs = [
    // P1 flies right through P2, which stands; then P2 flies left through P1.
    { from: [130, 160], moves: [[1, 0, 40], [0, 0, 30], [0, -1, 60]] },
    // Both fly toward each other, stop on top of each other, then part.
    { from: [140, 180], moves: [[1, -1, 12], [0, 0, 40], [-1, 1, 30]] },
    // Both at the left wall, then the right wall, one behind the other.
    { from: [80, 90], moves: [[-1, -1, 80], [0, 0, 20], [1, 1, 200], [1, 0, 30], [0, 1, 30]] },
  ];
  for (const { from, moves } of runs) {
    const game = pair(...from);
    let last = game.ships.map((ship) => BB.shownX(ship));
    for (const [m1, m2, steps] of moves) {
      for (let i = 0; i < steps; i++) {
        BB.step(game, [{ x: m1, fire: false }, { x: m2, fire: false }]);
        const now = game.ships.map((ship) => BB.shownX(ship));
        now.forEach((x, k) => {
          assert.ok(Math.abs(x - last[k]) <= STEP_MAX, `P${k + 1} moved ${Math.abs(x - last[k])} px in a step`);
          assert.ok(x >= FIELD.left + SHIP.width / 2 && x <= FIELD.right - SHIP.width / 2, `P${k + 1} inside the field`);
        });
        last = now;
      }
    }
  }
});

test('a player\'s own shot leaves from where the ship is shown', () => {
  const game = pair(160, 160);
  const x = BB.shownX(game.ships[1]);
  BB.step(game, [IDLE, { x: 0, fire: true }]);
  const shot = game.shots.find((s) => s.owner === 1);
  assert.ok(Math.abs(shot.x - x) <= BB.SPREAD_EASE);
  assert.notEqual(shot.x, game.ships[1].x);
});

// Changed on purpose: the double ship is gone; two close ships with subagents are spread like any two.
test('one player and ships far apart are shown at their true places; close ships with subagents are spread', () => {
  const solo = BB.createGame({ players: [true, false], rng: BB.seeded(3) });
  const rng = BB.seeded(5);
  for (let i = 0; i < 3000 && solo.phase !== 'over'; i++) {
    BB.step(solo, [BB.bot(solo, 0, rng), IDLE]);
    assert.equal(BB.shownX(solo.ships[0]), solo.ships[0].x);
  }
  const far = pair(120, 200);
  assert.deepEqual([...far.ships.map((ship) => BB.shownX(ship))], [120, 200]);
  const dual = pair(160, 164);
  BB.POWERUPS.addSubagents(dual.ships[0], 160, BB.POWERUPS.SUB.y);
  for (let i = 0; i < 20; i++) BB.step(dual, [IDLE, IDLE]);
  assert.ok(BB.shownX(dual.ships[1]) - BB.shownX(dual.ships[0]) >= BB.SPREAD - 1e-9);
});
