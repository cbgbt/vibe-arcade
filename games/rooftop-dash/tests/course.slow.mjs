// course.slow.mjs: prove that every course of Rooftop Dash can be run.
//
// Run: just check-slow (about 50 s; just check leaves it out)
//
// The test makes courses with a seeded random, as the game makes them, at
// the speeds of a real run and at fixed speeds from the start speed to the
// top speed. Then it searches over the inputs of a player: each step to
// jump in, how long to hold the button, and when to use the air jump and
// how long to hold it. Each step of the search is the game's own
// Course.stepRunner(), with the kit's coyote time and jump buffer.
//
// A runner who stands on a part of a roof (a "platform": a roof, or the part
// of a roof before or after a vent) can stay on it until its end, so the
// earliest landing on each platform is all that the search keeps. A course
// passes when the runner can be alive at its end. The test also counts, for
// each jump that the course needs, the steps in which a take-off works: a
// window of a few steps is fair to a person, one step is not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
const SEEDS = 12;                   // Courses for each kind of run.
const RUN_SECONDS = 75;             // A real run: the speed is at its top after about 37 s.
const FIXED_SECONDS = 30;           // A run at one fixed speed.
const FIXED_SPEEDS = [105, 135, 165, 195, 225];
const SCREEN_X = [92, 64];          // Where each player's runner is on the screen (game.js).
const MIN_WINDOW = 8;               // Steps: the fewest take-off steps that must work for each jump.
const LOOKBACK = 45;                // Steps before a platform's end that the search tries a take-off.
const COYOTE_STEPS = 7;             // Steps after the end: the coyote time and one more.
const HOLDS = [2, 5, 9, 14, Infinity];          // Steps that the button stays down for a jump.
const AIR_AT = Array.from({ length: 26 }, (_, i) => 2 + i * 2);   // Steps after the take-off for the air jump.
const AIR_HOLDS = [6, Infinity];
const MAX_FLIGHT = 120;             // Steps in the air at most.
const APEX_STEPS = 18;              // Steps from a take-off to the top of a full jump: the air jump of the longest jump.

/** Load the kit's feel tools and the course into a new sandbox; return its Course. */
function loadCourse() {
  const sandbox = vm.createContext({ console });
  for (const file of [join(GAME, 'kit-feel.js'), join(GAME, 'course.js')]) {
    vm.runInContext(readFileSync(file, 'utf8'), sandbox, { filename: file });
  }
  return sandbox.Course;
}

/** Return a seeded random function (mulberry32). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Make a course and run its world for `seconds`. Return the views of the
 * world at each step ({ scroll, speed, roofs }), and the platforms.
 */
function makeCourse(Course, seed, seconds, options) {
  const world = Course.createWorld(seeded(seed), { ...options, keepAll: true });
  const views = [{ scroll: world.scroll, speed: world.speed, roofs: world.roofs }];
  const steps = Math.round(seconds / Course.STEP);
  for (let i = 0; i < steps; i++) {
    Course.advanceWorld(world, Course.STEP);
    views.push({ scroll: world.scroll, speed: world.speed, roofs: world.roofs });
  }
  const platforms = [];
  world.roofs.forEach((roof, r) => {
    let from = roof.x;
    for (const ventX of roof.vents) {
      platforms.push({ roof: r, from, to: ventX });
      from = ventX + Course.ROOF.ventWidth;
    }
    platforms.push({ roof: r, from, to: roof.x + roof.width });
  });
  return { views, platforms, roofs: world.roofs };
}

/** Return the index of the platform under city position `x` (the runner is on a roof), or -1. */
function platformAt(platforms, x) {
  let found = -1;
  platforms.forEach((platform, i) => { if (x >= platform.from && x < platform.to) found = i; });
  if (found < 0) {
    // The middle can be just past a platform's end while the front or back is still on it.
    platforms.forEach((platform, i) => { if (x + 4 > platform.from && x - 4 < platform.to) found = i; });
  }
  return found;
}

/** Make a runner of `Course` that stands on a roof at the end of step `step`. */
function standingRunner(Course, screenX, view) {
  const runner = Course.createRunner(0, screenX);
  const roof = Course.roofAt(view, view.scroll + screenX);
  runner.y = roof.top;
  return runner;
}

/**
 * Search the course for one runner at `screenX`. Return { passed, end, minWindow,
 * tightest } where end is the furthest city x that the runner can stand on.
 */
function search(Course, course, screenX) {
  const { views, platforms } = course;
  const last = views.length - 1;
  const arrival = platforms.map(() => Infinity);
  arrival[0] = 0;
  let minWindow = Infinity;
  let tightest = null;
  let furthest = 0;
  let aliveAtEnd = false;
  for (let p = 0; p < platforms.length; p++) {
    const start = arrival[p];
    if (start === Infinity || start >= last) continue;
    furthest = p;
    // Run on the platform with no input: the last step on it.
    const runner = standingRunner(Course, screenX, views[start]);
    let end = start;
    for (let t = start + 1; t <= last; t++) {
      Course.stepRunner(runner, views[t], { press: false, hold: false }, Course.STEP);
      const x = views[t].scroll + screenX;
      if (runner.out || !runner.onRoof || platformAt(platforms, x) !== p) break;
      end = t;
    }
    if (end >= last) { furthest = platforms.length; break; }
    const working = new Set();
    const counted = end + MAX_FLIGHT < last;   // A jump near the end of the course may land after it.

    /** Try one input from `takeOff`; return 'land' (on a later platform), 'end' (alive at the end), 'back' or 'out'. */
    const attempt = (takeOff, hold, airAt, airHold) => {
      const from = Math.min(takeOff - 1, end);
      const body = standingRunner(Course, screenX, views[from]);
      for (let t = from + 1; t <= Math.min(last, takeOff + MAX_FLIGHT); t++) {
        const since = t - takeOff;
        const airSince = airAt === null ? -1 : since - airAt;
        const input = {
          press: since === 0 || airSince === 0,
          hold: (since >= 0 && since < hold) || (airSince >= 0 && airSince < airHold),
        };
        const events = Course.stepRunner(body, views[t], input, Course.STEP);
        if (body.out) return 'out';
        if (t === last) return 'end';
        if (events.some((event) => event.type === 'land')) {
          const q = platformAt(platforms, views[t].scroll + screenX);
          if (q <= p) return 'back';
          arrival[q] = Math.min(arrival[q], t);
          return 'land';
        }
      }
      return 'out';
    };

    for (let takeOff = Math.max(start + 1, end - LOOKBACK); takeOff <= Math.min(last, end + COYOTE_STEPS); takeOff++) {
      // A take-off so early that the longest jump comes back down on this platform cannot work.
      if (attempt(takeOff, Infinity, APEX_STEPS, Infinity) === 'back') continue;
      // The first input that works is enough for this take-off step.
      search: for (const airAt of [null, ...AIR_AT]) {
        for (const hold of HOLDS) {
          for (const airHold of airAt === null ? [0] : AIR_HOLDS) {
            const result = attempt(takeOff, hold, airAt, airHold);
            if (result === 'land' || result === 'end') {
              if (result === 'end') aliveAtEnd = true;
              working.add(takeOff);
              break search;
            }
          }
        }
      }
    }
    if (counted && working.size < minWindow) {
      minWindow = working.size;
      tightest = { platform: p, roof: course.roofs[platforms[p].roof], next: course.roofs[platforms[p].roof + 1], speed: views[end].speed, window: working.size };
    }
  }
  return { passed: aliveAtEnd || furthest >= platforms.length || arrival.some((a, i) => a < Infinity && platforms[i].to >= views[last].scroll + screenX), minWindow, tightest };
}

/** Check the courses of `kind` and return the smallest take-off window found. */
function checkCourses(kind, seconds, options) {
  const Course = loadCourse();
  let smallest = { minWindow: Infinity };
  for (let seed = 1; seed <= SEEDS; seed++) {
    const course = makeCourse(Course, seed, seconds, options);
    for (const screenX of SCREEN_X) {
      const result = search(Course, course, screenX);
      assert.ok(result.passed, `${kind}, seed ${seed}, runner at ${screenX}: no way through (tightest: ${JSON.stringify(result.tightest)})`);
      if (result.minWindow < smallest.minWindow) smallest = { ...result, seed, screenX };
    }
  }
  assert.ok(smallest.minWindow >= MIN_WINDOW, `${kind}: a jump has a take-off window of ${smallest.minWindow} steps: ${JSON.stringify(smallest.tightest)} (seed ${smallest.seed})`);
  return smallest;
}

test('every course of a real run can be run, with a fair take-off window', () => {
  const smallest = checkCourses('real run', RUN_SECONDS, {});
  console.log(`real run: smallest take-off window ${smallest.minWindow} steps (seed ${smallest.seed}, speed ${smallest.tightest.speed.toFixed(0)})`);
});

for (const speed of FIXED_SPEEDS) {
  test(`every course at a fixed speed of ${speed} px/s can be run`, () => {
    const smallest = checkCourses(`speed ${speed}`, FIXED_SECONDS, { startSpeed: speed, speedGain: 0 });
    console.log(`speed ${speed}: smallest take-off window ${smallest.minWindow} steps`);
  });
}

test('a robot in a demo runs the first 30 s of each course without help', () => {
  const Course = loadCourse();
  for (let seed = 1; seed <= SEEDS; seed++) {
    const world = Course.createWorld(seeded(seed));
    const runner = Course.createRunner(0, SCREEN_X[0]);
    for (let t = 0; t < 30 / Course.STEP; t++) {
      Course.advanceWorld(world, Course.STEP);
      Course.stepRunner(runner, world, Course.robotInput(runner, world), Course.STEP);
      assert.ok(!runner.out, `seed ${seed}: the robot is out (${runner.death}) after ${(t * Course.STEP).toFixed(1)} s`);
    }
  }
});
