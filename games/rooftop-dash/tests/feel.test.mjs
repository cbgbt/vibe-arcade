// feel.test.mjs: the feel windows of a runner in Rooftop Dash, step by step.
//
// Run: just check (feel.test.mjs) and just check-slow (course.slow.mjs)
//
// Each test builds a small flat world and drives Course.stepRunner() with
// exact inputs: coyote time and the jump buffer of the standard, the short
// jump on an early release, the hang at the top, the one air jump, the press
// near a landing that waits for a jump from the roof, and the close call
// over a vent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPEED = 150;                  // px/s of the test world.
const SCREEN_X = 92;
const TOP = 140;

/** Load the kit's feel tools and the course into a new sandbox; return { Course, FEEL }. */
function load() {
  const sandbox = vm.createContext({ console });
  for (const file of [join(GAME, 'kit-feel.js'), join(GAME, 'course.js')]) {
    vm.runInContext(readFileSync(file, 'utf8'), sandbox, { filename: file });
  }
  return { Course: sandbox.Course, FEEL: sandbox.Kit.feel.FEEL };
}

/** Make a world of `roofs` ({ x, width, top, vents }) that moves at SPEED, and a runner on it. */
function setup(roofs) {
  const { Course, FEEL } = load();
  const world = { speed: SPEED, scroll: 0, roofs: roofs.map((roof) => ({ vents: [], top: TOP, ...roof })) };
  const runner = Course.createRunner(0, SCREEN_X);
  runner.y = TOP;
  /** Do one step with `input`; return the types of its events. */
  const step = (input = {}) => {
    world.scroll += SPEED * Course.STEP;
    return [...Course.stepRunner(runner, world, { press: false, hold: false, ...input }, Course.STEP)].map((event) => event.type);
  };
  return { Course, FEEL, world, runner, step };
}

/** Run `step` with no input until the runner's middle passes city x `edge`; return the steps run. */
function runTo(setupResult, edge) {
  let count = 0;
  while (setupResult.world.scroll + SCREEN_X < edge) { setupResult.step(); count++; }
  return count;
}

test('coyote time: a press up to 100 ms after the feet leave the roof is a full jump from the roof', () => {
  for (let late = 1; late <= 8; late++) {
    const s = setup([{ x: -40, width: 200 }, { x: 400, width: 200 }]);
    runTo(s, 150);
    while (s.runner.onRoof) s.step();   // The step in which the feet leave the roof.
    for (let i = 1; i < late; i++) s.step();
    const events = s.step({ press: true, hold: true });
    const steps = Math.round(s.FEEL.coyote * 60);
    assert.deepEqual(events.filter((type) => type.endsWith('jump')), [late <= steps ? 'jump' : 'airjump'], `press ${late} steps after the edge`);
  }
});

test('jump buffer: a press up to 120 ms before the feet land jumps in the step they land', () => {
  const steps = Math.round(0.12 * 60);
  /**
   * Hop and press `early` steps before the first step on the roof; return the events of each step.
   * A press inside the buffer waits for the roof; an earlier one is the air jump.
   */
  const hop = (early) => {
    const s = setup([{ x: -40, width: 2000 }]);
    s.step({ press: true, hold: false });
    const trace = [];
    for (let i = 0; i < 60; i++) trace.push(s.step({ press: early !== null && i === LANDED - early }));
    return trace;
  };
  // The landing step: the kit's jump control starts a buffered jump in it (Kit.feel.jump().landed()).
  const LANDED = hop(null).findIndex((events) => events.includes('land'));
  for (let early = 1; early <= steps + 2; early++) {
    const events = hop(early)[LANDED];
    assert.deepEqual(events.includes('jump'), early <= steps, `press ${early} steps before the feet land: ${events}`);
    if (early <= steps) assert.deepEqual(events.slice(-2), ['land', 'jump'], 'the landing and the jump are in one step');
  }
});

test('an early release cuts the rise: a tap is lower than a held jump, and a held jump hangs at its top', () => {
  const heights = {};
  const airtime = {};
  for (const hold of [1, 6, Infinity]) {
    const s = setup([{ x: -40, width: 4000 }]);
    let top = TOP;
    let steps = 0;
    s.step({ press: true, hold: true });
    for (let i = 1; i < 200; i++) {
      const events = s.step({ hold: i < hold });
      top = Math.min(top, s.runner.y);
      steps++;
      if (events.includes('land')) break;
    }
    heights[hold] = TOP - top;
    airtime[hold] = steps;
  }
  assert.ok(heights[1] < 8, `a tap rises ${heights[1].toFixed(1)} px`);
  assert.ok(heights[1] < heights[6] && heights[6] < heights[Infinity], JSON.stringify(heights));
  assert.ok(heights[Infinity] > 35 && heights[Infinity] < 42, `a full jump rises ${heights[Infinity].toFixed(1)} px`);
  // The hang and the fast fall: the way down is quicker than the way up.
  const s = setup([{ x: -40, width: 4000 }]);
  s.step({ press: true, hold: true });
  let up = 0;
  let down = 0;
  for (let i = 0; i < 200; i++) {
    const events = s.step({ hold: true });
    // The parts outside the hang: gravity times BODY.fallScale makes the way down quicker.
    if (s.runner.vy < -s.Course.BODY.apexSpeed) up++;
    if (s.runner.vy > s.Course.BODY.apexSpeed) down++;
    if (events.includes('land')) break;
  }
  assert.ok(down < up, `${up} steps up, ${down} steps down, out of the hang`);
});

test('one air jump: a second press in the air does nothing until the runner lands', () => {
  const s = setup([{ x: -40, width: 4000 }]);
  assert.deepEqual(s.step({ press: true, hold: true }), ['jump']);
  for (let i = 0; i < 20; i++) s.step({ hold: true });
  assert.deepEqual(s.step({ press: true, hold: true }), ['airjump']);
  for (let i = 0; i < 4; i++) s.step({ hold: true });
  assert.deepEqual(s.step({ press: true, hold: true }), []);
});

test('a press in the air just before a safe landing waits for the jump from the roof', () => {
  const s = setup([{ x: -40, width: 4000 }]);
  s.step({ press: true, hold: true });
  // Fall until the next step would be within the buffer of the landing.
  let events = [];
  while (!(s.runner.vy > 0 && TOP - s.runner.y < 10)) s.step({ hold: true });
  events = s.step({ press: true, hold: true });
  assert.ok(!events.includes('airjump'), 'no air jump just before the landing');
  let jumped = false;
  for (let i = 0; i < 8 && !jumped; i++) jumped = s.step({ hold: true }).includes('jump');
  assert.ok(jumped, 'the press jumps from the roof on landing');
  assert.equal(s.runner.airJumps, 1, 'the air jump is still there');
});

test('a jump that only just clears a vent is a close call; a high one is not; a low one is out', () => {
  const ventX = 300;
  /** Jump from where the runner's middle is at `takeOff`, holding for `hold` steps; return all events. */
  const tryJump = (takeOff, hold) => {
    const s = setup([{ x: -40, width: 800, vents: [ventX] }]);
    runTo(s, takeOff);
    const all = [...s.step({ press: true, hold: true })];
    for (let i = 1; i < 80; i++) all.push(...s.step({ hold: i < hold }));
    return all;
  };
  const results = [];
  for (let hold = 1; hold <= 40; hold++) {
    for (let takeOff = 240; takeOff < 300; takeOff += 3) results.push(tryJump(takeOff, hold));
  }
  assert.ok(results.some((events) => events.includes('near')), 'some jump is a close call');
  assert.ok(results.some((events) => !events.includes('near') && !events.includes('out')), 'some jump clears it well');
  assert.ok(results.some((events) => events.includes('out')), 'some jump hits it');
  assert.ok(results.every((events) => !(events.includes('near') && events.includes('out'))), 'a hit is never also a close call');
});

test('footsteps follow the run: one each stride, not in the air', () => {
  const s = setup([{ x: -40, width: 4000 }]);
  let steps = 0;
  for (let i = 0; i < 120; i++) if (s.step().includes('step')) steps++;
  const expected = (SPEED * 2) / s.Course.BODY.stride;
  assert.ok(Math.abs(steps - expected) <= 1, `${steps} steps in 2 s, ${expected.toFixed(1)} expected`);
  s.step({ press: true, hold: true });
  let inAir = 0;
  for (let i = 0; i < 20; i++) if (s.step({ hold: true }).includes('step')) inAir++;
  assert.equal(inAir, 0);
});
