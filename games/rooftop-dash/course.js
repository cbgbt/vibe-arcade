// course.js: the world of Rooftop Dash without pictures or sound.
//
// It holds the speed of the run, the roofs and their vents, and the moves of
// a runner in one fixed step: jumps with coyote time and a jump buffer (from
// Kit.feel), the short jump on an early release, the hang at the top of a
// jump, the fast fall, the jump in the air, landings, footsteps, close calls
// over a vent, and the two ways out (a fall and a vent). stepRunner() returns
// the events of the step; game.js draws them and plays their sounds.
//
// The roof maker limits each gap by the reach of a real jump at the speed of
// the run, so that every course can be run. tests/course.test.mjs loads this
// file in Node and proves it with a search over the inputs of a player.
(() => {
  const Kit = globalThis.Kit;
  if (!Kit || !Kit.feel) throw new Error('course.js: load kit-feel.js before course.js');

  const STEP = 1 / 60;                // s: one fixed step of the kit's loop.
  const SCREEN = Object.freeze({ width: 320, height: 180 });   // Game pixels, as Kit.WIDTH and Kit.HEIGHT.

  /** The speed of the city: game pixels per second, and its gain per second. */
  const RUN = Object.freeze({ startSpeed: 105, maxSpeed: 225, speedGain: 3.2 });

  /** The body of a runner. Speeds in game pixels per second, sizes in game pixels. */
  const BODY = Object.freeze({
    gravity: 620,                     // px/s^2 while the runner rises.
    fallScale: 1.45,                  // Gravity times this after the top of a jump: a fast fall.
    apexSpeed: 35,                    // px/s: below this rise or fall speed, a held jump hangs.
    apexScale: 0.5,                   // Gravity times this in the hang at the top of a held jump.
    maxFall: 340,                     // px/s: the fall speed stops growing here.
    jumpSpeed: 215,                   // px/s up at the start of a jump from a roof.
    airJumpSpeed: 190,                // px/s up at the start of the jump in the air.
    cutSpeed: 60,                     // px/s: the rise that stays when the button comes up early.
    airJumps: 1,                      // Jumps in the air after a jump from a roof, or after a fall from one.
    halfWidth: 4,                     // Half the part of the runner that stands on a roof or hits.
    height: 18,                       // The runner from the feet to the top of the head.
    landMargin: 4,                    // A runner this far below a roof top still gets on it.
    fallDepth: 6,                     // The run ends when the feet are this far below the screen.
    stride: 22,                       // px of roof for each footstep.
    nearMiss: 5,                      // px of air over a vent that counts as a close call.
  });

  /** The roofs that the course is made of. Sizes in game pixels. */
  const ROOF = Object.freeze({
    first: Object.freeze({ x: -40, width: 330, top: 132 }),
    minTop: 92,
    maxTop: 146,
    minWidth: 70,
    maxWidth: 170,
    rise: 15,                         // The most that a roof is higher than the roof before it.
    drop: 24,                         // The most that a roof is lower.
    minGap: 18,
    gapTime: Object.freeze([0.16, 0.34]),   // s: a gap is the city's travel in this much time...
    reachShare: 0.8,                  // ...and at most this part of the reach of a full jump with the air jump.
    ventWidth: 10,
    ventHeight: 12,
    ventRoofWidth: 140,               // Only a roof wider than this can have a vent.
    ventChance: 0.8,
    ventPlace: Object.freeze([0.5, 0.6]),    // Where the vent is, as a part of the roof's width.
    ventFirst: 0.4,                   // A vent is never before this part of the roof's width.
    ventRunway: 6,                    // px of roof that stays after the landing of a short jump over a vent.
    leadTime: 3,                      // s: a roof is made about this long before the runners reach it.
    ahead: 60,                        // px: roofs are made this far past the right edge of the screen.
    behind: 20,                       // px: roofs this far past the left edge are dropped.
  });

  const PIXELS_PER_METER = 10;
  const VENT_GRACE = 1;               // px: a runner this far into a vent's side still does not hit it.
  const VENT_TOP_GRACE = 2;           // px: feet this far into a vent's top still do not hit it.
  const VENT_TAKE_OFF_RANGE = 80;     // px before a vent where the roof maker tries a take-off over it.
  const ROBOT_LOOK_SECONDS = 0.9;     // s: a robot plans a jump when an edge or a vent is this near.
  const ROBOT_MARGIN_STEPS = 3;       // A robot jumps when a jump this many steps later would not work.
  const ROBOT_VENT_ROOM = 0.15;       // s of run that a robot wants between its landing and a vent.
  const ROBOT_EDGE_ROOM = 4;          // px: a robot does not plan to land on the last pixels of a roof.
  const ROBOT_FLIGHT_STEPS = 240;     // Steps of a planned jump at most.
  const ROBOT_HOLDS = [Infinity, 16, 10, 6, 3];      // Steps to hold, the plain jump first.
  const ROBOT_AIR_AT = [null, 20, 16, 24, 12, 28, 8, 32];   // Steps after the jump for the air jump; null: none.
  const OUT_FALL_SCALE = 1.45;        // Gravity times this for a runner that is out.
  const OUT_VENT_SPEED = 150;         // px/s up: a vent throws a runner up.
  const OUT_VENT_PUSH = 50;           // px/s back: and back.
  const OUT_WALL_SPEED = 20;          // px/s down: a runner that hits a wall slides down it at least this fast.

  /**
   * Return the gravity on a body that moves at `vy` (positive is down) while
   * the button is held (`hold`) or not: a hang at the top of a held jump,
   * and a fast fall after the top.
   */
  function gravityOf(vy, hold) {
    if (hold && Math.abs(vy) < BODY.apexSpeed) return BODY.gravity * BODY.apexScale;
    return vy > 0 ? BODY.gravity * BODY.fallScale : BODY.gravity;
  }

  /** Move a body ({ y, vy }) through one step in the air; `hold` is the button. */
  function fly(body, hold, dt) {
    if (!hold && body.vy < -BODY.cutSpeed) body.vy = -BODY.cutSpeed;
    body.vy = Math.min(BODY.maxFall, body.vy + gravityOf(body.vy, hold) * dt);
    body.y += body.vy * dt;
  }

  // ------------------------------------------------------------- the world

  /**
   * Make a world. `random` returns a number in [0, 1) (Math.random in play;
   * a seeded one in a test). `options`: startSpeed, speedGain (to test one
   * speed), keepAll (keep the roofs that are behind the screen).
   */
  function createWorld(random, options = {}) {
    const world = {
      random,
      speed: options.startSpeed === undefined ? RUN.startSpeed : options.startSpeed,
      speedGain: options.speedGain === undefined ? RUN.speedGain : options.speedGain,
      keepAll: Boolean(options.keepAll),
      scroll: 0,                      // How far the city has moved, in game pixels.
      time: 0,                        // s of the run.
      roofs: [{ ...ROOF.first, vents: [], seed: 1 }],
    };
    buildRoofs(world);
    return world;
  }

  /** Return a random number from `low` up to `high` with the world's random. */
  function between(world, low, high) {
    return low + world.random() * (high - low);
  }

  /** Move the world through one step: the speed grows, the city moves, and new roofs come. */
  function advanceWorld(world, dt) {
    world.time += dt;
    world.speed = Math.min(RUN.maxSpeed, world.speed + world.speedGain * dt);
    world.scroll += world.speed * dt;
    buildRoofs(world);
  }

  /** Return the speed that the runners will have when they reach a roof that is made now. */
  function arrivalSpeed(world) {
    return Math.min(RUN.maxSpeed, world.speed + world.speedGain * ROOF.leadTime);
  }

  const reachCache = new Map();

  /**
   * Return how far (px, from the runner's middle at the edge) a gap can be,
   * at `speed`, to a roof `rise` px higher (negative: lower), with a full
   * jump from the edge and the air jump at its best moment, so that the
   * runner's front is above the far roof's top when it gets there.
   */
  function reach(speed, rise) {
    const key = `${Math.round(speed)}:${Math.round(rise)}`;
    if (reachCache.has(key)) return reachCache.get(key);
    let best = 0;
    // Each moment for the air jump, in steps after the take-off; -1 is none.
    for (let airAt = -1; airAt < 90; airAt++) {
      const body = { y: 0, vy: -BODY.jumpSpeed };
      let x = 0;
      for (let step = 0; step < 300; step++) {
        if (step === airAt) body.vy = -BODY.airJumpSpeed;
        fly(body, true, STEP);
        x += speed * STEP;
        if (body.vy > 0 && body.y > -rise + BODY.landMargin) break;
        if (body.vy > 0) best = Math.max(best, x + BODY.halfWidth);
      }
    }
    reachCache.set(key, best);
    return best;
  }

  /**
   * Return the nearest x where the middle of a runner can land after a jump
   * from a roof with top `top` that clears a vent at `ventX` at `speed`: the
   * search tries each take-off point before the vent and each hold of the
   * button. Return null when no jump clears it.
   */
  function ventLanding(speed, ventX, top) {
    const hitTop = top - ROOF.ventHeight + VENT_TOP_GRACE;
    let nearest = null;
    for (let before = 2; before <= VENT_TAKE_OFF_RANGE; before += 2) {
      for (let hold = 1; hold < 40; hold++) {
        const body = { y: top, vy: -BODY.jumpSpeed };
        let x = ventX - BODY.halfWidth - before;
        let cleared = true;
        for (let step = 0; step < 300; step++) {
          fly(body, step < hold, STEP);
          x += speed * STEP;
          const overVent = x + BODY.halfWidth > ventX + VENT_GRACE && x - BODY.halfWidth < ventX + ROOF.ventWidth - VENT_GRACE;
          if (overVent && body.y > hitTop) { cleared = false; break; }
          if (body.vy > 0 && body.y >= top) break;
        }
        // A landing on the vent's top or before it is no landing after it.
        if (cleared && x - BODY.halfWidth >= ventX + ROOF.ventWidth && (nearest === null || x < nearest)) nearest = x;
      }
    }
    return nearest;
  }

  /** Make the next roof after the last one, at the world's speed. */
  function nextRoof(world) {
    const last = world.roofs[world.roofs.length - 1];
    const speed = world.speed;
    const top = Math.round(Math.max(ROOF.minTop, Math.min(ROOF.maxTop, last.top + between(world, -ROOF.rise, ROOF.drop))));
    const width = Math.floor(between(world, ROOF.minWidth, ROOF.maxWidth));
    const wanted = Math.max(ROOF.minGap, speed * between(world, ...ROOF.gapTime));
    // The speed only grows, so the reach at the speed of now is the shortest one.
    const gap = Math.round(Math.min(wanted, reach(speed, last.top - top) * ROOF.reachShare));
    const x = last.x + last.width + Math.max(ROOF.minGap, gap);
    const roof = { x, width, top, vents: [], seed: Math.floor(between(world, 1, 1000)) };
    if (width > ROOF.ventRoofWidth && world.random() < ROOF.ventChance) {
      // A short jump over the vent must come down on the roof, at the speed the runners will have.
      let ventX = Math.round(x + width * between(world, ...ROOF.ventPlace));
      const landing = ventLanding(arrivalSpeed(world), ventX, top);
      const over = landing === null ? Infinity : landing + BODY.halfWidth + ROOF.ventRunway - (x + width);
      if (over > 0) ventX -= Math.ceil(over);
      if (ventX >= x + width * ROOF.ventFirst) roof.vents.push(ventX);
    }
    return roof;
  }

  /** Add roofs to the right until the city reaches past the screen; drop the roofs behind it. */
  function buildRoofs(world) {
    let last = world.roofs[world.roofs.length - 1];
    while (last.x + last.width < world.scroll + SCREEN.width + ROOF.ahead) {
      last = nextRoof(world);
      world.roofs.push(last);
    }
    if (!world.keepAll) {
      while (world.roofs.length > 1 && world.roofs[0].x + world.roofs[0].width < world.scroll - ROOF.behind) world.roofs.shift();
    }
  }

  /** Return the roof under a runner whose middle is at city position `x`, or null. */
  function roofAt(world, x) {
    const { roofs } = world;
    let low = 0;
    let high = roofs.length - 1;
    // The roofs are in order of x: find the last roof that starts left of the runner's front.
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (roofs[middle].x < x + BODY.halfWidth) low = middle;
      else high = middle - 1;
    }
    const roof = roofs[low];
    return roof && x + BODY.halfWidth > roof.x && x - BODY.halfWidth < roof.x + roof.width ? roof : null;
  }

  /** Return the vent of `roof` that a runner at city position `x` overlaps, or null. */
  function ventAt(roof, x, grace) {
    if (!roof) return null;
    for (const ventX of roof.vents) {
      if (x + BODY.halfWidth > ventX + grace && x - BODY.halfWidth < ventX + ROOF.ventWidth - grace) return ventX;
    }
    return null;
  }

  // ------------------------------------------------------------- a runner

  /** Make a runner for player `index` (0 or 1) at `screenX`, standing on the first roof. */
  function createRunner(index, screenX) {
    return {
      index,
      screenX,
      x: screenX,                     // Draw position (Kit.feel.mark): x is the screen x.
      y: ROOF.first.top,
      vy: 0,
      onRoof: true,
      airJumps: BODY.airJumps,
      control: Kit.feel.jump(),       // Coyote time and the jump buffer of the standard.
      stride: 0,                      // px run on roofs, for the footsteps.
      foot: 0,
      plan: null,                     // A robot's plan of its jump: { hold, airAt, step }.
      nearVent: null,                 // The vent under the runner now, for a close call.
      nearClear: Infinity,
      out: false,
      death: null,                    // 'fall', 'wall' or 'vent'.
      meters: 0,
    };
  }

  /**
   * Return true when a runner in the air at { y, vy } comes down safely on a
   * roof (not on a vent, not into a wall) within `seconds` (Infinity: at all),
   * with the button held (`hold`) or not.
   */
  function landsSafely(world, screenX, y, vy, hold, seconds = Infinity) {
    const body = { y, vy };
    let x = world.scroll + screenX;
    for (let t = 0; t < seconds && body.y < SCREEN.height + BODY.fallDepth; t += STEP) {
      const before = body.y;
      fly(body, hold, STEP);
      x += world.speed * STEP;
      const roof = roofAt(world, x);
      if (ventAt(roof, x, VENT_GRACE) !== null && body.y > roof.top - ROOF.ventHeight + VENT_TOP_GRACE) return false;
      if (roof && body.y >= roof.top) return before <= roof.top + BODY.landMargin;
    }
    return false;
  }

  /** End a runner's run: `death` is 'fall', 'wall' or 'vent'. */
  function knockOut(runner, death, events) {
    runner.out = true;
    runner.death = death;
    runner.onRoof = false;
    if (death === 'vent') runner.vy = -OUT_VENT_SPEED;
    if (death === 'wall') runner.vy = Math.max(runner.vy, OUT_WALL_SPEED);
    events.push({ type: 'out', death });
  }

  /** Move a runner that is out: it falls off the screen. */
  function moveOut(runner, world, dt) {
    runner.vy += BODY.gravity * OUT_FALL_SCALE * dt;
    runner.y += runner.vy * dt;
    // A fall keeps the runner's speed; a wall holds it; a vent throws it back.
    if (runner.death === 'wall') runner.screenX -= world.speed * dt;
    if (runner.death === 'vent') runner.screenX -= (world.speed + OUT_VENT_PUSH) * dt;
    runner.x = runner.screenX;
  }

  /** True when a runner that is out has left the screen. */
  function gone(runner) {
    return runner.out && runner.y > SCREEN.height + BODY.height * 2;
  }

  /**
   * Move one runner through one step, after advanceWorld(). `input` is
   * { press, hold } for the main button. Return the events of the step, in
   * order: { type: 'jump' | 'airjump' | 'land' (speed) | 'step' | 'near' |
   * 'out' (death) }.
   */
  function stepRunner(runner, world, input, dt) {
    const events = [];
    if (runner.out) {
      moveOut(runner, world, dt);
      return events;
    }
    if (runner.control.update(dt, runner.onRoof, input.press)) {
      runner.vy = -BODY.jumpSpeed;
      runner.onRoof = false;
      runner.airJumps = BODY.airJumps;
      events.push({ type: 'jump' });
    } else if (input.press && !runner.onRoof && !runner.control.canJump && runner.airJumps > 0
      && !landsSafely(world, runner.screenX, runner.y, runner.vy, input.hold, Kit.feel.FEEL.jumpBuffer)) {
      // A press just before a safe landing waits in the buffer for a jump from the roof.
      runner.vy = -BODY.airJumpSpeed;
      runner.airJumps -= 1;
      runner.control.clearPress();
      events.push({ type: 'airjump' });
    }

    const wasOnRoof = runner.onRoof;
    const before = runner.y;
    fly(runner, input.hold, dt);
    const x = world.scroll + runner.screenX;
    const roof = roofAt(world, x);
    runner.onRoof = false;
    if (roof && runner.y >= roof.top) {
      if (before > roof.top + BODY.landMargin) {
        knockOut(runner, 'wall', events);
        return events;
      }
      if (!wasOnRoof) {
        events.push({ type: 'land', speed: runner.vy });
        runner.stride = (runner.foot + 0.5) * BODY.stride;   // The next step comes half a stride later.
      }
      runner.y = roof.top;
      runner.vy = 0;
      runner.onRoof = true;
      runner.airJumps = BODY.airJumps;
      // A press that waits in the jump buffer jumps in the step the feet land.
      if (!wasOnRoof && runner.control.landed()) {
        runner.vy = -BODY.jumpSpeed;
        runner.onRoof = false;
        events.push({ type: 'jump' });
      }
    }

    // A vent: a hit ends the run; a jump that only just clears it is a close call.
    if (runner.nearVent !== null && x - BODY.halfWidth >= runner.nearVent + ROOF.ventWidth - VENT_GRACE) {
      if (runner.nearClear <= BODY.nearMiss) events.push({ type: 'near' });
      runner.nearVent = null;
    }
    const ventX = ventAt(roof, x, VENT_GRACE);
    if (ventX !== null) {
      const clear = roof.top - ROOF.ventHeight + VENT_TOP_GRACE - runner.y;
      if (clear < 0) {
        knockOut(runner, 'vent', events);
        return events;
      }
      if (runner.nearVent !== ventX) runner.nearClear = Infinity;
      runner.nearVent = ventX;
      runner.nearClear = Math.min(runner.nearClear, clear);
    }
    if (runner.y > SCREEN.height + BODY.fallDepth) {
      knockOut(runner, 'fall', events);
      return events;
    }

    if (runner.onRoof) {
      runner.stride += world.speed * dt;
      const foot = Math.floor(runner.stride / BODY.stride);
      if (foot !== runner.foot) {
        runner.foot = foot;
        events.push({ type: 'step' });
      }
    }
    runner.x = runner.screenX;
    runner.meters = Math.floor(world.scroll / PIXELS_PER_METER);
    return events;
  }

  /**
   * Return true when a jump from the roof under a robot, `delay` steps from
   * now, with the inputs of `plan`, comes down safely on a roof past city x
   * `beyond` (the far side of the vent or the edge ahead).
   */
  function planWorks(world, runner, plan, delay, beyond) {
    const body = { y: runner.y, vy: -BODY.jumpSpeed };
    let speed = world.speed;
    let x = world.scroll + runner.screenX + speed * STEP * delay;
    if (!roofAt(world, x)) return false;
    for (let step = 0; step < ROBOT_FLIGHT_STEPS; step++) {
      if (step === plan.airAt) body.vy = -BODY.airJumpSpeed;
      const before = body.y;
      fly(body, plannedHold(plan, step), STEP);
      if (step > 0) {                         // The world moved before the step of the press.
        speed = Math.min(RUN.maxSpeed, speed + world.speedGain * STEP);
        x += speed * STEP;
      }
      const roof = roofAt(world, x);
      if (ventAt(roof, x, VENT_GRACE) !== null && body.y > roof.top - ROOF.ventHeight + VENT_TOP_GRACE) return false;
      if (roof && body.y >= roof.top) {
        // A landing just before a vent leaves no room to jump it.
        const trap = roof.vents.some((ventX) => ventX > x && ventX - x < world.speed * ROBOT_VENT_ROOM + BODY.halfWidth);
        const onCorner = x - BODY.halfWidth > roof.x + roof.width - ROBOT_EDGE_ROOM;
        return before <= roof.top + BODY.landMargin && x - BODY.halfWidth >= beyond && !trap && !onCorner;
      }
      if (body.y > SCREEN.height + BODY.fallDepth) return false;
    }
    return false;
  }

  /** True when a robot that follows `plan` holds the button `step` steps after its jump. */
  function plannedHold(plan, step) {
    return step < plan.hold || (plan.airAt !== null && step >= plan.airAt);
  }

  /** Return the first plan of a robot's jump past `beyond` that works `delay` steps from now, or null. */
  function findPlan(world, runner, delay, beyond) {
    for (const airAt of ROBOT_AIR_AT) {
      for (const hold of ROBOT_HOLDS) {
        const plan = { hold, airAt, step: 0 };
        if (planWorks(world, runner, plan, delay, beyond)) return plan;
      }
    }
    return null;
  }

  /**
   * Return what a robot does with the main button in this step: { press,
   * hold }. On a roof near an edge or a vent it jumps a few steps before the
   * last moment that a jump still works, and keeps the plan of that jump in
   * the air: how long to hold, and when to jump again.
   */
  function robotInput(runner, world) {
    const x = world.scroll + runner.screenX;
    const roof = roofAt(world, x);
    if (runner.onRoof && roof) {
      runner.plan = null;
      const vent = roof.vents.find((ventX) => ventX > x);
      const obstacle = (vent === undefined ? roof.x + roof.width : vent) - x;
      const beyond = vent === undefined ? roof.x + roof.width : vent + ROOF.ventWidth;
      if (obstacle > world.speed * ROBOT_LOOK_SECONDS) return { press: false, hold: true };
      if (findPlan(world, runner, ROBOT_MARGIN_STEPS, beyond)) return { press: false, hold: true };
      runner.plan = findPlan(world, runner, 0, beyond);
      return { press: runner.plan !== null || obstacle < world.speed * STEP * 2 + BODY.halfWidth, hold: true };
    }
    if (runner.plan) {
      const plan = runner.plan;
      plan.step += 1;
      return { press: plan.step === plan.airAt, hold: plannedHold(plan, plan.step) };
    }
    // No plan (the robot ran off an edge): keep a jump that lands well, else jump again.
    if (landsSafely(world, runner.screenX, runner.y, runner.vy, true)) return { press: false, hold: true };
    return { press: runner.airJumps > 0 && runner.vy >= -BODY.apexSpeed, hold: true };
  }

  globalThis.Course = {
    STEP, SCREEN, RUN, BODY, ROOF, PIXELS_PER_METER,
    createWorld, advanceWorld, roofAt, reach, createRunner, stepRunner, robotInput, gone, landsSafely,
  };
})();
