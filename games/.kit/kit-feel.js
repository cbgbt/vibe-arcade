// kit-feel.js: small tools that make a game feel good to play.
//
// Hitstop (the world stops for some steps after a hit), screen shake with
// decay, a flash, squash and stretch, coyote time and jump buffering, a
// general input buffer, easing functions, and the interpolation of positions
// between two fixed steps. docs/sound-and-feel.md ("Feel") gives the numbers
// to use and the reasons.
//
// All tools count in seconds and change only in update(dt), which the game
// calls once in each fixed step. So they do the same thing at any frame
// rate, and the tests in games/.kit/tests/ run them in Node without a page.
(() => {
  const Kit = (globalThis.Kit = globalThis.Kit || {});

  /** The standard windows and limits of feel (docs/sound-and-feel.md has the same numbers). */
  const FEEL = Object.freeze({
    hitstop: Object.freeze({ light: 3 / 60, medium: 5 / 60, heavy: 8 / 60, max: 12 / 60 }),
    coyote: 0.1,                // s: a jump still works this long after the feet leave the ground.
    jumpBuffer: 0.12,           // s: a jump pressed this long before landing happens on landing.
    buffer: 0.1,                // s: any other action pressed this long too early still happens.
    shake: Object.freeze({ max: 4, halfLife: 0.06 }),  // game pixels; s for half the shake to go.
    flash: Object.freeze({ max: 0.6, seconds: 0.1, perSecond: 3 }),  // opacity; s; flashes in one second.
  });

  const EPSILON = 1e-6;         // Seconds that count as zero, against rounding of steps.
  const SHAKE_MIN = 0.25;       // A shake smaller than this many pixels stops.
  const SQUASH_FREQUENCY = 6;   // Hz of the spring that brings a squash back.
  const SQUASH_DAMPING = 0.45;  // Part of critical damping: below 1 it goes a little past.
  const SQUASH_MAX = 0.6;       // The most a shape squashes or stretches.

  let steps = 0;                // Fixed steps done since the page opened.

  /** The kit's loop calls this at the start of each fixed step. */
  function nextStep() {
    steps += 1;
  }

  // ------------------------------------------------------------- math

  /** Return `value` kept inside [low, high]. */
  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  /** Return the value at `t` (0 to 1) of the way from `a` to `b`. */
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /** Return `value` moved toward `target` by `delta` at most. */
  function approach(value, target, delta) {
    return value < target ? Math.min(target, value + delta) : Math.max(target, value - delta);
  }

  /**
   * Easing functions: each takes t from 0 to 1 and returns 0 at 0 and 1 at
   * 1. "out" arrives softly, "in" leaves softly; back and elastic go past
   * the end and come back.
   */
  const ease = Object.freeze({
    linear: (t) => t,
    inQuad: (t) => t * t,
    outQuad: (t) => t * (2 - t),
    inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
    outCubic: (t) => 1 - (1 - t) ** 3,
    inOutSine: (t) => (1 - Math.cos(Math.PI * t)) / 2,
    outBack: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
    outElastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  });

  // ------------------------------------------------------------- interpolation

  /**
   * Mark the position of `body` (an object with x and y) at the start of a
   * step, before the step moves it. Call it again after a jump to a new
   * place (a respawn), so that the body does not slide there.
   */
  function mark(body) {
    body.lastX = body.x;
    body.lastY = body.y;
    body.markStep = steps;
  }

  /**
   * Return the x at which to draw `body` between the last step and this one;
   * `alpha` is the value that the loop gives to draw(). A body that was not
   * marked in the last step (it does not move, or the world is in hitstop)
   * draws at its position.
   */
  function drawX(body, alpha) {
    return body.markStep === steps ? lerp(body.lastX, body.x, alpha) : body.x;
  }

  /** Return the y at which to draw `body`; see drawX(). */
  function drawY(body, alpha) {
    return body.markStep === steps ? lerp(body.lastY, body.y, alpha) : body.y;
  }

  // ------------------------------------------------------------- hitstop

  /**
   * Make a hitstop: the world stops for a short time after a hit, so that
   * the hit feels heavy. In update(): `if (stop.update(dt)) return;` after
   * the parts that always move (effects, shake).
   */
  function hitstop() {
    let left = 0;
    return {
      /** Stop the world for `seconds` (use FEEL.hitstop.light, medium or heavy). A longer stop wins. */
      start(seconds) {
        left = Math.max(left, Math.min(seconds, FEEL.hitstop.max));
      },
      /** Count one step. Return true while the world is stopped in this step. */
      update(dt) {
        if (left <= EPSILON) return false;
        left -= dt;
        return true;
      },
      /** True while a stop is waiting or running. */
      get active() {
        return left > EPSILON;
      },
    };
  }

  // ------------------------------------------------------------- shake and flash

  /**
   * Make a screen shake. add() starts or grows it; it goes away by half each
   * FEEL.shake.halfLife. x and y are the offset to draw the world at, in
   * whole pixels, changed once a step.
   */
  function shake() {
    let size = 0;
    const state = {
      x: 0,
      y: 0,
      /** Shake by about `pixels` (FEEL.shake.max at most). */
      add(pixels) {
        size = Math.min(FEEL.shake.max, Math.max(size, pixels));
      },
      /** Do one step. */
      update(dt) {
        size *= 0.5 ** (dt / FEEL.shake.halfLife);
        if (size < SHAKE_MIN) size = 0;
        state.x = Math.round((Math.random() * 2 - 1) * size) || 0;   // || 0: no -0.
        state.y = Math.round((Math.random() * 2 - 1) * size) || 0;
      },
      /** Stop the shake. */
      clear() {
        size = 0;
        state.x = 0;
        state.y = 0;
      },
    };
    return state;
  }

  /**
   * Make a flash of the whole screen that fades out. At most
   * FEEL.flash.perSecond flashes start in one second, for players who are
   * sensitive to flashing light; a flash that comes too soon is left out.
   */
  function flash() {
    let color = '#fff';
    let length = 0;
    let left = 0;
    let since = Infinity;       // Seconds since the last flash started.
    return {
      /** Flash `seconds` long in `color`. */
      start(flashColor = '#fff', seconds = FEEL.flash.seconds) {
        if (since < 1 / FEEL.flash.perSecond) return;
        color = flashColor;
        length = seconds;
        left = seconds;
        since = 0;
      },
      /** Do one step. */
      update(dt) {
        left = Math.max(0, left - dt);
        since += dt;
      },
      /**
       * Draw the flash over a screen of `width` x `height`. It draws in screen
       * space, so that it covers the whole screen also while the world shakes.
       */
      draw(ctx, width, height) {
        if (left <= 0) return;
        ctx.save();
        if (ctx.setTransform) ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = FEEL.flash.max * (left / length);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      },
      /** Stop the flash. */
      clear() {
        left = 0;
      },
    };
  }

  // ------------------------------------------------------------- squash and stretch

  /**
   * Make a squash-and-stretch spring. hit(amount) squashes the shape
   * (amount > 0: wider and lower, as on landing) or stretches it
   * (amount < 0: thinner and taller, as on a jump). x and y are the scale
   * factors to draw with; x * y stays 1, so the shape keeps its area.
   * hit() changes the shape at once, so that the picture that a hitstop
   * holds is the squashed one.
   */
  function squash() {
    let value = 0;
    let speed = 0;
    const omega = 2 * Math.PI * SQUASH_FREQUENCY;
    const state = {
      x: 1,
      y: 1,
      /** Squash (positive) or stretch (negative) by `amount`, for example 0.3; the shape changes now. */
      hit(amount) {
        value = clamp(amount, -SQUASH_MAX, SQUASH_MAX);
        speed = 0;
        shape();
      },
      /** Do one step. */
      update(dt) {
        speed += (-omega * omega * value - 2 * SQUASH_DAMPING * omega * speed) * dt;
        value = clamp(value + speed * dt, -SQUASH_MAX, SQUASH_MAX);
        shape();
      },
    };
    /** Set x and y from the value of the spring. */
    function shape() {
      state.x = 1 + value;
      state.y = 1 / (1 + value);
    }
    return state;
  }

  // ------------------------------------------------------------- input windows

  /**
   * Make an input buffer: a press that comes up to `seconds` too early still
   * counts. In each step: press() when the button went down, take() where
   * the action can happen (true uses the press), update(dt) at the end.
   */
  function buffer(seconds = FEEL.buffer) {
    let age = Infinity;
    return {
      /** Remember a press in this step. */
      press() {
        age = 0;
      },
      /** True when a press waits that is not too old. */
      get ready() {
        return age <= seconds + EPSILON;
      },
      /** Use the waiting press: return true if one was ready. */
      take() {
        if (age > seconds + EPSILON) return false;
        age = Infinity;
        return true;
      },
      /** Forget the waiting press. */
      clear() {
        age = Infinity;
      },
      /** Do one step: the press gets older. */
      update(dt) {
        age += dt;
      },
    };
  }

  /**
   * Make a coyote timer: a jump still works for `seconds` after the feet
   * leave the ground, because a player presses late at an edge.
   * observe(grounded) at the start of the step, ready and use() for the
   * jump, update(dt) at the end of the step.
   */
  function coyote(seconds = FEEL.coyote) {
    let air = Infinity;
    return {
      /** Tell the timer if the body is on the ground at the start of this step. */
      observe(grounded) {
        if (grounded) air = 0;
      },
      /** True when a ground jump can start. */
      get ready() {
        return air <= seconds + EPSILON;
      },
      /** A ground jump started: no second one until the body is on the ground again. */
      use() {
        air = Infinity;
      },
      /** Do one step. */
      update(dt) {
        air += dt;
      },
    };
  }

  /**
   * Make a jump control with coyote time and a jump buffer. In each step:
   * update(dt, grounded, pressed) before the body moves (grounded: on the
   * ground at the start of the step); it returns true when the ground jump
   * starts now. Then, after the move, in a step in which the body landed:
   * landed(); it returns true when a buffered press starts the jump in this
   * landing step. A jump in the air (a double jump) is the game's own rule.
   */
  function jump(options = {}) {
    const late = coyote(options.coyote === undefined ? FEEL.coyote : options.coyote);
    const early = buffer(options.buffer === undefined ? FEEL.jumpBuffer : options.buffer);
    let started = false;        // The ground jump started in this step.
    return {
      /** Do one step, before the body moves. Return true when the ground jump starts now. */
      update(dt, grounded, pressed) {
        // The press gets older at the start of the step, so that update() and
        // landed() in one step see the same age.
        early.update(dt);
        late.update(dt);
        if (pressed) early.press();
        late.observe(grounded);
        started = late.ready && early.ready;
        if (started) {
          early.take();
          late.use();
        }
        return started;
      },
      /**
       * The body landed in this step (call it after the move). Return true
       * when a press that waits in the buffer starts the jump now.
       */
      landed() {
        if (started || !early.ready) return false;
        early.take();
        late.use();
        started = true;
        return true;
      },
      /** True when the next ground jump can still start (on the ground or in coyote time). */
      get canJump() {
        return late.ready;
      },
      /** True when a press waits in the jump buffer for the ground. */
      get buffered() {
        return early.ready;
      },
      /** Forget a waiting press, for example when the game uses it for an air jump. */
      clearPress() {
        early.clear();
      },
    };
  }

  Kit.feel = { FEEL, nextStep, clamp, lerp, approach, ease, mark, drawX, drawY, hitstop, shake, flash, squash, buffer, coyote, jump };
})();
