// worlds.js: when an enemy hits a ship, the whole field reacts in that enemy's own way.
//
// Three world effects for each enemy kind, nine in all, picked from a shuffled bag for each kind, so the
// same one never plays twice in a row. All three of a kind share its color and its idea:
//   boss (HALLUCINATION, purple): reality stops being reliable.
//     haze   the field ripples in slow waves like hot air, with drifting purple mist.
//     ghosts the formation turns into pale see-through ghosts that sway, then turn back.
//     wrong  the formation wears the wrong sprites (each other's, or a tiny Ghosty), corrected one by one.
//   moth (RACE CONDITION, red): time falls out of step.
//     tear   the field splits down the middle; the halves slip up and down, then lock back.
//     echo   everything leaves late red copies of itself that catch up.
//     bands  alternating bands of the field run early and late (slide left and right), then sync.
//   bug  (SYNTAX BUG, green): the code breaks.
//     source the formation turns into code characters, then compiles back row by row under a green bar.
//     sag    the formation sags in the middle as if a support was removed, with an unclosed `{`, then snaps up.
//     sweep  a squiggly red-green underline runs along the rows, and the stars fall as code characters.
//
// Only the background (stars), the formation and the wreck distort. game.js draws them to a layer, and
// this file draws the layer back distorted; living ships, enemy shots, divers and the captive are drawn
// after it, undistorted, at their true places. Drawing only: nothing here touches the rules or their rng.
//
// The limits are in LIMITS, and tests/worlds.test.mjs tests them.
(() => {
  const BB = (globalThis.BugBash = globalThis.BugBash || {});

  // Three sizes. full: no ship is flying, so nothing needs dodging. solo: a subagent was hit and no other
  // player's ship is flying (one player). soft: a partner's ship is flying, or the attract demo.
  const LIMITS = Object.freeze({
    fullSeconds: 1.6,      // No ship alive: the big version. The next ship comes 2 s after the hit at the soonest...
    respawnGap: 0.3,       // ...and the world is normal at least this long before it (1.6 + 0.3 <= 2).
    fullStrength: 1.6,     // The full version's size (1 was the size before 2026-12-25).
    soloSeconds: 1.0,      // A subagent was hit with no partner flying: plainly seen, short enough to play through.
    soloStrength: 0.8,
    softSeconds: 0.8,      // A partner is still flying, or the demo.
    softStrength: 0.4,     // The soft version's size.
    captureStrength: 1.7,  // A capture by the beam: the hallucination at its strongest.
    fadeSeconds: 0.2,      // A ship comes while a full effect plays: it fades out in this time.
    rampIn: 0.3,           // Seconds to grow...
    rampOut: 0.4,          // ...and to settle back. Smooth: no full-field brightness step, no strobe.
    tintAlpha: 0.14,       // A color wash covers this much of the field at strength 1...
    tintMax: 0.22,         // ...and never more than this (docs/feel.md allows a 60 % flash).
    maxShift: 12,          // px: the most any band or half of the field moves.
  });

  const COLORS = Object.freeze({
    boss: { main: '#a36bff', light: '#e6dcff', mist: 'rgb(163 107 255 / 18%)' },
    moth: { main: '#ff4f6d', light: '#ffb0bd' },
    bug: { main: '#7dff9a', light: '#b9ff6b', error: '#ff4f6d' },
  });

  const VARIANTS = Object.freeze({
    boss: ['haze', 'ghosts', 'wrong'],
    moth: ['tear', 'echo', 'bands'],
    bug: ['source', 'sag', 'sweep'],
  });
  const ALL = Object.freeze(Object.entries(VARIANTS).flatMap(([kind, list]) => list.map((variant) => ({ kind, variant }))));
  const NAMES = Object.freeze({
    haze: 'HAZE', ghosts: 'GHOSTS', wrong: 'WRONG ANSWERS',
    tear: 'TEAR', echo: 'ECHO', bands: 'INTERLEAVE',
    source: 'SOURCE VIEW', sag: 'UNCLOSED BRACKET', sweep: 'ERROR SWEEP',
  });

  const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

  /** The world effects of one page. `random` is for looks only (never the rules' rng). */
  function createWorld(random = Math.random) {
    const bags = { boss: [], moth: [], bug: [] };
    const last = { boss: null, moth: null, bug: null };
    const world = { now: null, reduced: false };

    /** The next variant of `kind`: a shuffled bag of its three, never the last one again. */
    world.pick = (kind) => {
      const bag = bags[kind];
      if (!bag.length) {
        const fresh = [...VARIANTS[kind]];
        for (let i = fresh.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
        }
        if (fresh[0] === last[kind]) fresh.push(fresh.shift());   // A new bag never starts with the last one.
        bag.push(...fresh);
      }
      last[kind] = bag.shift();
      return last[kind];
    };

    /**
     * An enemy of `kind` hit a ship. `level`: 'full', 'solo' or 'soft' (see LIMITS); `soft: true` is 'soft'.
     * `capture`: the beam took it.
     * `variant` forces one (the preview). A second hit replaces the first: one world effect at a time.
     */
    world.start = (kind, options = {}) => {
      if (!(kind in VARIANTS)) kind = 'bug';
      const variant = options.variant || world.pick(kind);
      const level = options.level || (options.soft ? 'soft' : 'full');
      const soft = level !== 'full';
      const strength = level === 'soft' ? LIMITS.softStrength : level === 'solo' ? LIMITS.soloStrength
        : options.capture ? LIMITS.captureStrength : LIMITS.fullStrength;
      const seconds = level === 'soft' ? LIMITS.softSeconds : level === 'solo' ? LIMITS.soloSeconds : LIMITS.fullSeconds;
      world.now = { kind, variant, level, soft, strength, t: 0, seconds, fade: null, seed: random() * 1000 };
      return world.now;
    };

    /** Move by dt. `alive`: a ship is alive now; a full effect then fades out within LIMITS.fadeSeconds. */
    world.update = (dt, alive = false) => {
      const now = world.now;
      if (!now) return;
      now.t += dt;
      if (alive && now.level === 'full' && now.fade === null) now.fade = { from: world.amount(), t: 0 };
      if (now.fade) now.fade.t += dt;
      if (now.t >= now.seconds || (now.fade && now.fade.t >= LIMITS.fadeSeconds)) world.now = null;
    };

    /** How strong the effect is now, 0 to its strength (full 1.6, capture 1.7). */
    world.amount = () => {
      const now = world.now;
      if (!now) return 0;
      const up = smooth(now.t / LIMITS.rampIn);
      const down = smooth((now.seconds - now.t) / LIMITS.rampOut);
      let a = Math.min(up, down) * now.strength;
      if (now.fade) a = Math.min(a, now.fade.from * Math.max(0, 1 - now.fade.t / LIMITS.fadeSeconds));
      return a;
    };

    /**
     * How much further than its size the full version moves: 1 up to strength 1 (soft and solo are
     * unchanged), 1.5 at the full strength 1.6. Only the moves; the washes follow amount() alone.
     */
    world.boost = () => 1 + 0.5 * Math.max(0, Math.min(1, (world.amount() - 1) / (LIMITS.fullStrength - 1)));

    /** 0 to 1 through the effect. */
    world.progress = () => (world.now ? Math.min(1, world.now.t / world.now.seconds) : 0);

    /** Forget it: a new stage, a new game, the ready screen. */
    world.clear = () => { world.now = null; };

    return world;
  }

  // ------------------------------------------------------------- drawing (browser only)

  /** A layer the size of the screen, in screen coordinates, crisp. */
  function makeLayer(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    return { canvas, ctx: c };
  }

  let tintLayer = null;
  /** The layer, tinted in `color` (copied once, then washed over in source-atop): no per-pixel work. */
  function tinted(layer, color) {
    if (!tintLayer || tintLayer.canvas.width !== layer.width) tintLayer = makeLayer(layer.width, layer.height);
    const c = tintLayer.ctx;
    c.globalCompositeOperation = 'copy';
    c.drawImage(layer, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = color;
    c.fillRect(0, 0, layer.width, layer.height);
    c.globalCompositeOperation = 'source-over';
    return tintLayer.canvas;
  }

  /**
   * Draw the distortable layer back onto ctx with the world effect now. `field` is FIELD (left, right, width).
   * `rows` are the y of the formation's rows (for the error sweep). With no effect, a plain copy.
   */
  function drawLayer(ctx, layer, world, field, info = {}) {
    const now = world.now;
    const a = world.amount();
    if (!now || a <= 0) { ctx.drawImage(layer, 0, 0); return; }
    const motion = world.reduced ? 0 : 1;   // Reduced motion: still versions, that only fade.
    const t = now.t;
    const H = layer.height;
    const L = field.left;
    const W = field.width;
    const cx = L + W / 2;
    const v = now.variant;
    const b = world.boost();   // The full version moves further still (1 for soft and solo).
    const shift = (k) => Math.round(Math.min(LIMITS.maxShift, k * a * b) * motion);
    if (v === 'haze') {
      // Rows of 2 px sway sideways in slow waves; purple mist drifts across.
      for (let y = 0; y < H; y += 2) {
        const dx = Math.round((Math.sin(y * 0.09 + t * 4.2) * 3.2 + Math.sin(y * 0.031 - t * 2.1) * 1.6) * a * b * motion);
        ctx.drawImage(layer, L, y, W, 2, L + dx, y, W, 2);
      }
      ctx.fillStyle = COLORS.boss.mist;
      for (let i = 0; i < 6; i++) {
        const mx = L + ((i * 53 + t * 18 * (i % 2 ? 1 : -1) + now.seed) % W + W) % W;
        const my = 20 + i * 24 + Math.sin(t * 1.5 + i) * 6;
        ctx.globalAlpha = Math.min(1, a) * 0.9;
        ctx.beginPath();
        ctx.ellipse(mx, my, 26, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      wash(ctx, field, H, COLORS.boss.main, a);
    } else if (v === 'tear') {
      // The field splits down the middle; the left half slips up, the right half down, then they lock.
      const d = shift(6);
      const half = Math.floor(W / 2);
      ctx.drawImage(layer, L, 0, half, H, L, -d, half, H);
      ctx.drawImage(layer, L + half, 0, W - half, H, L + half, d, W - half, H);
      ctx.fillStyle = COLORS.moth.main;
      ctx.globalAlpha = Math.min(1, a * 1.4);
      for (let y = 0; y < H; y += 3) {
        const jag = Math.round(Math.sin(y * 1.7 + now.seed) * 1.5);
        ctx.fillRect(L + half + jag - 1, y, 2, 3);
      }
      ctx.globalAlpha = 1;
      wash(ctx, field, H, COLORS.moth.main, a * 0.6);
    } else if (v === 'echo') {
      // Late red copies trail behind, down and to the left, and catch up as the effect ends.
      ctx.drawImage(layer, 0, 0);
      const red = tinted(layer, COLORS.moth.main);
      for (const [k, alpha] of [[2, 0.5], [1, 0.4]]) {
        const lag = Math.max(world.reduced ? 0 : k, shift(3.5 * k));   // Even the soft echo trails by a pixel or two.
        ctx.globalAlpha = alpha * Math.min(1, 0.4 + a);
        ctx.drawImage(red, L, 0, W, H, L - lag, Math.round(lag * 0.6), W, H);
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(layer, L, 0, W, H, L, 0, W, H);   // The present on top: the copies trail behind it.
    } else if (v === 'bands') {
      // Bands of 10 px: the odd ones run early (right), the even ones late (left), out of step, with red seams.
      const band = 10;
      for (let y = 0, i = 0; y < H; y += band, i++) {
        const phase = Math.sin(t * 7 + (i % 2 ? 0 : Math.PI * 0.6));
        const dx = (i % 2 ? 1 : -1) * Math.round(Math.min(LIMITS.maxShift, (3 + 2 * phase) * Math.min(LIMITS.captureStrength, a) * b) * motion);
        ctx.drawImage(layer, L, y, W, band, L + dx, y, W, band);
        ctx.fillStyle = COLORS.moth.main;
        ctx.globalAlpha = Math.min(1, a) * 0.5;
        ctx.fillRect(L, y, W, 1);
        ctx.globalAlpha = 1;
      }
    } else if (v === 'sag') {
      // Columns of 4 px drop down, most in the middle, as if the support were gone; at the end they snap
      // up with a small overshoot. An unclosed green `{` hangs at the left of the formation.
      const end = now.seconds - t < LIMITS.rampOut ? Math.sin((1 - (now.seconds - t) / LIMITS.rampOut) * Math.PI) * -0.25 : 0;
      for (let x = 0; x < W; x += 4) {
        const dy = Math.round((Math.sin(Math.PI * (x + 2) / W) * Math.min(26, 14 * a * b) + end * 4 * Math.min(1, a / Math.max(0.01, now.strength))) * motion);
        ctx.drawImage(layer, L + x, 0, 4, H, L + x, dy, 4, H);
      }
      const top = (info.rows && info.rows.length ? info.rows[0] : 30) - 6;
      const bottom = (info.rows && info.rows.length ? info.rows[info.rows.length - 1] : 70) + 6;
      ctx.globalAlpha = Math.min(1, a * 1.5);
      bracket(ctx, L + 3, top, bottom, COLORS.bug.main);
      ctx.globalAlpha = 1;
      wash(ctx, field, H, COLORS.bug.main, a * 0.5);
    } else {
      // ghosts, wrong, source, sweep: the layer stays put; game.js changes how the formation and stars look.
      ctx.drawImage(layer, 0, 0);
      // ghosts: no wash, so that it never reads as the haze; the ghosts themselves carry the purple.
      if (v === 'wrong') wash(ctx, field, H, COLORS.boss.main, a * 0.8);
      else if (v === 'source') {
        wash(ctx, field, H, COLORS.bug.main, a * 0.8);
        // The compile bar: a green line that sweeps down, turning code back into sprites as it passes.
        const y = compileY(world, info);
        ctx.fillStyle = COLORS.bug.main;
        ctx.globalAlpha = Math.min(1, a * 1.5) * 0.8;
        ctx.fillRect(L, Math.round(y), W, 1);
        ctx.globalAlpha = 1;
      } else if (v === 'sweep') {
        squiggles(ctx, world, field, info.rows || [], a);
      }
    }
  }

  /** A color wash over the field, at most LIMITS.tintAlpha; it rises and falls smoothly with the effect. */
  function wash(ctx, field, h, color, a) {
    ctx.globalAlpha = Math.min(LIMITS.tintMax, LIMITS.tintAlpha * a);
    ctx.fillStyle = color;
    ctx.fillRect(field.left, 0, field.width, h);
    ctx.globalAlpha = 1;
  }

  /** A tall `{`, 2 px thick, from top to bottom at x. */
  function bracket(ctx, x, top, bottom, color) {
    const mid = Math.round((top + bottom) / 2);
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, top, 3, 2);
    ctx.fillRect(x + 1, top + 1, 2, mid - top - 2);
    ctx.fillRect(x - 1, mid - 1, 3, 2);
    ctx.fillRect(x + 1, mid + 1, 2, bottom - mid - 2);
    ctx.fillRect(x + 2, bottom - 1, 3, 2);
  }

  /** Where the source view's compile bar is now: it sweeps down the formation in the second half. */
  function compileY(world, info) {
    const rows = info.rows && info.rows.length ? info.rows : [30, 70];
    const top = rows[0] - 8;
    const bottom = rows[rows.length - 1] + 8;
    const p = smooth((world.progress() - 0.35) / 0.45);
    return top + (bottom - top) * p;
  }

  /** The error sweep: a squiggly underline, red and green by turns, runs along under each row. */
  function squiggles(ctx, world, field, rows, a) {
    const p = smooth(world.progress() / 0.6);
    const fade = Math.min(1, a * 1.5);
    rows.forEach((ry, r) => {
      const len = Math.round(field.width * Math.min(1, p * 1.3 - r * 0.08));
      const start = r % 2 ? field.right - len : field.left;
      for (let x = 0; x < len; x++) {
        const px = start + x;
        const y = ry + 7 + (Math.floor((px + world.now.t * 30) / 2) % 2);
        ctx.globalAlpha = fade;
        ctx.fillStyle = Math.floor(px / 6) % 2 ? COLORS.bug.error : COLORS.bug.main;
        ctx.fillRect(px, y, 1, a > 1.2 ? 2 : 1);   // The full version: a thicker underline.
      }
    });
    ctx.globalAlpha = 1;
  }

  /** True when the formation enemy at index i of n is still in the wrong look (the one-by-one correction). */
  function stillWrong(world, enemy, i, n, info = {}) {
    const now = world.now;
    if (!now || world.amount() <= 0.02) return false;
    if (now.variant === 'source') return enemy.y > compileY(world, info) + 2;
    if (now.variant === 'wrong') {
      const order = ((i * 7919 + Math.floor(now.seed)) % n) / n;   // A fixed, mixed order of correction.
      return world.progress() < 0.3 + order * 0.55;
    }
    return false;
  }

  BB.WORLDS = { LIMITS, COLORS, VARIANTS, ALL, NAMES, createWorld, makeLayer, drawLayer, stillWrong, compileY, smooth };
})();
