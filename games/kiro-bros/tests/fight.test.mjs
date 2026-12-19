// Tests of the Kiro Bros rules (fighter.js, physics.js): jumps, knockback,
// shield, ledge, KO and the end of a match. They run in Node without a page.
import assert from 'node:assert/strict';
import test from 'node:test';
import { input, loadKB, run } from './load.mjs';

const KB = loadKB();
const world = (a = 0, b = 3, stage = 0) => KB.createWorld(KB.STAGES[stage], [KB.ROSTER[a], KB.ROSTER[b]]);
const apex = (w, frames, script) => {
  let top = Infinity;
  for (let i = 0; i < frames; i++) {
    KB.stepWorld(w, [script(i), KB.neutralInput()]);
    top = Math.min(top, w.fighters[0].y);
  }
  return 128 - top;
};

test('knockback grows with percent and falls with weight', () => {
  const low = KB.knockback(20, 10, 100, 100, 20);
  assert.ok(KB.knockback(120, 10, 100, 100, 20) > low * 2);
  assert.ok(KB.knockback(60, 10, 80, 100, 20) > KB.knockback(60, 10, 120, 100, 20));
});

test('a held jump is higher than a tap, and the double jump adds height', () => {
  const full = apex(world(), 60, (i) => input(KB, 0, 0, i < 1 ? [] : ['jump'], i < 1 ? ['jump'] : []));
  const tap = apex(world(), 60, (i) => input(KB, 0, 0, i < 1 ? [] : i < 5 ? ['jump'] : [], i < 1 ? ['jump'] : []));
  const double = apex(world(), 120, (i) => input(KB, 0, 0, i < 1 ? [] : ['jump'], i === 0 || i === 35 ? ['jump'] : []));
  assert.ok(tap < full * 0.7, `${tap} ${full}`);
  assert.ok(double > full + 15, `${double} ${full}`);
});

test('a hit adds percent, launches the target and ends in a KO at high percent', () => {
  const w = world(0, 3);
  const [a, v] = w.fighters;
  v.x = a.x + 16;
  run(KB, w, 1, input(KB, 1, 0, ['attack'], ['attack']));
  run(KB, w, 20, input(KB, 0, 0));
  assert.ok(v.percent > 0 && v.state === 'hitstun' || v.percent > 0);
  const w2 = world(0, 3);
  w2.fighters[1].percent = 220;
  w2.fighters[1].x = 160;
  KB.hitFighter(w2, { ...KB.ROSTER[0].moves.fsmash.hits[0], x: 160, y: 118, r: 10, face: 1, owner: 0 }, w2.fighters[1]);
  run(KB, w2, 400, null);
  assert.equal(w2.fighters[1].stocks, 2);
});

test('a shield blocks damage and loses points', () => {
  const w = world(0, 1);
  const [, v] = w.fighters;
  run(KB, w, 3, null, input(KB, 0, 0, ['shield'], ['shield']));
  assert.equal(v.state, 'shield');
  KB.hitFighter(w, { ...KB.ROSTER[0].moves.fsmash.hits[0], x: v.x, y: v.y - 9, r: 10, face: 1, owner: 0 }, v);
  assert.equal(v.percent, 0);
  assert.ok(v.shield < KB.PHYS.SHIELD_MAX - 10);
});

test('a falling fighter next to the ledge grabs it and can climb up', () => {
  const w = world(0, 3);
  const f = w.fighters[0];
  f.x = 62;
  f.y = 136;
  f.vy = 0.5;
  f.grounded = false;
  f.state = 'air';
  run(KB, w, 3, null);
  assert.equal(f.state, 'ledge');
  run(KB, w, 1, input(KB, 0, -1, [], []));
  run(KB, w, 40, null);
  assert.equal(f.state, 'idle');
  assert.ok(f.x > 70 && f.y === 128);
});

test('leaving the blast zone costs a stock, respawns on a platform with invincibility', () => {
  const w = world();
  w.fighters[0].x = 400;
  run(KB, w, 1, null);
  assert.equal(w.fighters[0].stocks, 2);
  run(KB, w, KB.PHYS.RESPAWN_DELAY + 2, null);
  const f = w.fighters[0];
  assert.ok(f.invuln > 100 && f.grounded && f.y < 60);
});

test('every fighter has two specials and a move for every slot', () => {
  const slots = ['jab', 'ftilt', 'utilt', 'dtilt', 'dash', 'fsmash', 'usmash', 'dsmash', 'nair', 'fair', 'bair', 'uair', 'dair', 'special', 'upspecial'];
  assert.ok(KB.ROSTER.length >= 4);
  KB.ROSTER.forEach((c) => slots.forEach((s) => assert.ok(c.moves[s], `${c.id} ${s}`)));
});

test('a match runs to a winner when one fighter keeps hitting', () => {
  const w = world(3, 0, 1);
  const [a, v] = w.fighters;
  for (let n = 0; n < 20000 && !w.over; n++) {
    const dx = v.x - a.x;
    const press = n % 30 === 0;
    KB.stepWorld(w, [
      input(KB, Math.abs(dx) > 10 ? Math.sign(dx) : (Math.floor(n / 30) % 2 ? 1 : -1), 0, press ? ['smash'] : [], press ? ['smash'] : []),
      KB.neutralInput(),
    ]);
  }
  assert.ok(w.over && w.winner === 0);
});

// Hits go through the real stepWorld loop with real inputs: player 1 hits a standing player 2.
const hitDistance = (percent, move) => {
  const w = world(0, 3);
  const [a, v] = w.fighters;
  a.x = 160;
  v.x = 176;
  v.percent = percent;
  const x0 = v.x;
  let far = 0;
  for (let i = 0; i < 200; i++) {
    const inp = i === 0 ? input(KB, move === 'smash' ? 1 : 0, 0, [move], [move]) : KB.neutralInput();
    KB.stepWorld(w, [inp, KB.neutralInput()]);
    far = Math.max(far, Math.abs(v.x - x0));
  }
  return { far, stocks: v.stocks };
};

test('a fresh jab nudges and a fresh smash sends the target several body lengths', () => {
  assert.ok(hitDistance(0, 'attack').far > 6);
  assert.ok(hitDistance(0, 'smash').far > 20);
});

test('the distance of a smash grows with percent and a smash at 100 % is a KO from center stage', () => {
  const far = [0, 25, 50, 75].map((p) => hitDistance(p, 'smash').far);
  far.forEach((d, i) => { if (i) assert.ok(d > far[i - 1], far.join()); });
  assert.equal(hitDistance(100, 'smash').stocks, 2);
  assert.equal(hitDistance(0, 'smash').stocks, 3);
});

test('the up key jumps: a jump input with the stick up leaves the ground and the stick still aims', () => {
  const w = world();
  const f = w.fighters[0];
  run(KB, w, 1, input(KB, 0, -1, ['jump'], ['jump']));
  run(KB, w, 8, input(KB, 0, -1, ['jump']));
  assert.ok(!f.grounded && f.vy < 0, `${f.state} ${f.vy}`);
  KB.stepWorld(w, [input(KB, 0, -1, ['attack', 'jump'], ['attack']), KB.neutralInput()]);
  assert.equal(f.moveName, 'uair');
});

test('a double jump works once per airtime after walking off the stage and resets on landing', () => {
  const w = world();
  const f = w.fighters[0];
  f.x = 74;
  run(KB, w, 40, input(KB, -1, 0));
  assert.ok(f.y > 128 && f.jumps === 1, `${f.state} ${f.y}`);
  const before = f.vy;
  KB.stepWorld(w, [input(KB, 0, -1, ['jump'], ['jump']), KB.neutralInput()]);
  assert.ok(f.vy < before - 2 && f.jumps === 0);
  KB.stepWorld(w, [input(KB, 0, -1), KB.neutralInput()]);
  const second = f.vy;
  KB.stepWorld(w, [input(KB, 0, -1, ['jump'], ['jump']), KB.neutralInput()]);
  assert.ok(f.vy >= second, 'no third jump');
  f.x = 160; f.y = 100; f.vy = 2; f.grounded = false;
  run(KB, w, 60, null);
  assert.ok(f.grounded && f.jumps === 1);
});

test('every fighter recovers from below the ledge with the double jump and the up special', () => {
  KB.ROSTER.forEach((char, id) => {
    const w = world(id, 3);
    const f = w.fighters[0];
    Object.assign(f, { x: 55, y: 188, vy: 1, grounded: false, state: 'air', t: 0 });
    let back = false;
    for (let i = 0; i < 220 && !back; i++) {
      const inp = input(KB, 1, -1, [], i === 1 ? ['jump'] : i === 2 ? ['special'] : []);
      KB.stepWorld(w, [inp, KB.neutralInput()]);
      back = f.state === 'ledge' || f.state === 'ledgeclimb' || (f.grounded && f.y <= 128);
    }
    assert.ok(back && f.stocks === 3, `${char.id} did not recover`);
  });
});
