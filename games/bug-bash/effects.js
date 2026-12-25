// effects.js: what an attack looks like, one look for each kind of enemy.
//
// Each enemy kind has one identity in its shot, its dive and the way a ship
// it hits comes apart:
//   bug  (SYNTAX BUG, green):       shot `;`, no trail; a hit bursts the ship into falling code characters.
//   moth (RACE CONDITION, red):     shot two offset dashes; dives with a short, dim double image;
//                                   a hit splits the ship into two ghosts of itself that slide apart.
//   boss (HALLUCINATION, purple):   shot a diamond that shimmers; a hit (and a capture) cuts the ship
//                                   into horizontal slices that glitch, then dissolve.
//
// Readable beats showy. The limits are in LIMITS, in one place, and
// tests/effects.test.mjs tests them. In short: one hit effect for each player,
// 0.7 s at most; a hard cap on particles, which drops the oldest decoration
// (never a shot or an enemy, which are not particles); decoration is drawn
// behind the enemies, shots and ships and never inside the box around a
// living ship; enemy shots have their own color, which no effect uses; and
// decoration thins out when many enemies dive, and in the attract demo.
//
// The logic has no drawing in it, so the tests run it in Node; the draw
// functions take the canvas context. All art here is original.
(() => {
  const BB = (globalThis.BugBash = globalThis.BugBash || {});

  const LIMITS = Object.freeze({
    hitSeconds: 0.7,          // A hit effect's whole life. The next ship comes 2 s after a hit at the soonest.
    hitsAtOnce: 2,            // One for each player; a new hit on the same player replaces its old one.
    pairScale: 0.6,           // Both players hit together: both effects at this size.
    maxParticles: 64,         // On the screen at once. When full, the oldest decoration goes.
    particleSeconds: 0.6,     // A particle lives this long at most.
    shipGuard: 3,             // px around a living ship's sprite that no decoration covers.
    tearColor: '#ff4f6d',
    tearTilt: 0.7,            // radians: how far each half of a race condition's hit tips over by its end.     // The race condition's red, along the torn edge of its hit.
    ghostAlpha: 0.75,         // The race condition's hit: the two ghosts start this dim and fade out.
    trailCopies: 1,           // Images in a race condition's trail (a reviewer took 2 for extra enemies).
    trailGap: 3,              // Steps between the images of a trail.
    trailAlpha: [0.16],       // Opacity of each image of a trail: dim.
    calmFrom: 3,              // Divers on the screen at which decoration starts to thin out.
    calmPerDiver: 0.12,       // Less decoration for each diver past calmFrom...
    calmFloor: 0.4,           // ...down to this share.
    trailMaxDivers: 3,        // With more divers than this (of any kind), no trails at all.
    attractScale: 0.5,        // Decoration in the attract demo.
    starAlpha: 0.45,          // The stars in play: dim, so that no star is taken for an enemy shot.
    shake: { hit: 3, half: 2, captured: 2 },   // px; docs/feel.md: 4 at most.
    killSeconds: 0.4,         // An enemy's own small effect when a player destroys it.
    killsAtOnce: 8,           // At the cap the oldest goes.
    // Hitstop (Kit.feel.FEEL.hitstop): heavy for a lost ship, medium for a lost half or a capture. No flash for a hit.
  });

  // The enemy shots' own colors: no effect, star or banner in play uses them. Orange, so that a shot is not
  // taken for a player's shot (thin lines in the player's color and white; Player 2 is often yellow).
  const SHOT_COLORS = Object.freeze({ fill: '#ff7a1a', core: '#ffe9c2', edge: '#05040f' });

  // Each kind's shot: a solid 3 x 5 pellet in the shots' fill color, the size of its true hit area (the rules
  // test a point against the ship's box with a margin of 1 px across and 2 px up and down), with the kind's
  // mark in the pale core color: [dx, dy] around the shot's place.
  const SHOT_BODY = [-1, -2, 3, 5];
  const SHOT_SHAPES = Object.freeze({
    bug: [[0, -2], [0, 0], [0, 1], [-1, 2]],                                 // ;
    moth: [[-1, -2], [-1, -1], [-1, 0], [1, 0], [1, 1], [1, 2]],             // two marks out of step
    boss: [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]],                        // a diamond
  });

  // The look of each kind's attack: colors of its decoration, never SHOT_COLORS.
  const KIND_LOOK = Object.freeze({
    bug: { colors: ['#b9ff6b', '#7dff9a', '#46d16a'], hit: 'code' },
    moth: { colors: ['#ff4f6d', '#ffb0bd'], hit: 'split' },
    boss: { colors: ['#a36bff', '#7af2ff', '#ff8fd0'], hit: 'glitch' },
  });

  // Code characters for the syntax bug's hit, 3 x 5, original.
  const GLYPHS = [
    ['.##', '.#.', '##.', '.#.', '.##'],   // {
    ['##.', '.#.', '.##', '.#.', '##.'],   // }
    ['...', '.#.', '...', '.#.', '#..'],   // ;
    ['..#', '.#.', '#..', '.#.', '..#'],   // <
    ['..#', '..#', '.#.', '#..', '#..'],   // /
    ['.#.', '#..', '#..', '#..', '.#.'],   // (
  ];

  /** How much decoration to draw now, 0 to 1: less when many enemies dive, and in the demo. */
  function calm(divers, attract) {
    const busy = Math.max(0, divers - LIMITS.calmFrom) * LIMITS.calmPerDiver;
    return Math.max(LIMITS.calmFloor, 1 - busy) * (attract ? LIMITS.attractScale : 1);
  }

  /** Make the effects of one game page. `random` is for looks only (never the rules' rng). */
  function createEffects(random = Math.random) {
    const fx = { particles: [], hits: [], kills: [], trails: new Map(), level: 1, attract: false, divers: 0 };

    /** Add a particle; at the cap the oldest one goes. */
    function add(p) {
      if (fx.particles.length >= LIMITS.maxParticles) fx.particles.shift();
      p.life = Math.min(p.life, LIMITS.particleSeconds);
      p.age = 0;
      fx.particles.push(p);
    }

    /** Throw `count` (before calm) square particles from (x, y). */
    fx.burst = (x, y, colors, count, speed = 60, life = 0.4) => {
      const n = Math.max(1, Math.round(count * fx.level));
      for (let i = 0; i < n; i++) {
        const a = random() * Math.PI * 2;
        const v = speed * (0.3 + random() * 0.7);
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: life * (0.5 + random() * 0.5), color: colors[i % colors.length], glyph: -1 });
      }
    };

    /**
     * A ship (or a lost half) of `player` at (x, y) is hit by an enemy of `kind`.
     * `away` is -1 or 1, the side to send the effect to (away from a living half), or 0.
     */
    fx.hit = (kind, player, x, y, options = {}) => {
      const look = KIND_LOOK[kind] || KIND_LOOK.bug;
      fx.hits = fx.hits.filter((h) => h.player !== player);
      const hit = { kind, look: look.hit, player, x, y, t: 0, scale: 1, away: options.away || 0, ship: options.ship ?? player, seed: random() * 1000 };
      if (fx.hits.length) { fx.hits.forEach((h) => { h.scale = LIMITS.pairScale; }); hit.scale = LIMITS.pairScale; }
      fx.hits.push(hit);
      while (fx.hits.length > LIMITS.hitsAtOnce) fx.hits.shift();
      const s = hit.scale * Math.max(fx.level, 0.6);   // The hit is the big moment: it thins out less than the rest.
      if (look.hit === 'code') {
        const n = Math.round(9 * s);
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (random() - 0.5) * 2.4 + (hit.away * 0.6);
          const v = 40 + random() * 40;
          add({ x: x + (random() - 0.5) * 10, y: y + (random() - 0.5) * 10, vx: Math.cos(a) * v * s, vy: Math.sin(a) * v * s, g: 160,
            life: LIMITS.hitSeconds, color: look.colors[i % 2], glyph: i % GLYPHS.length });
        }
      } else {
        fx.burst(x, y, look.colors, 6 * hit.scale, 50, 0.4);
      }
      return hit;
    };

    /** A hallucination's beam takes a ship: the same glitch, smaller, as the ship goes up to it. */
    fx.captured = (player, x, y) => {
      const hit = fx.hit('boss', player, x, y);
      hit.scale *= 0.6;
    };

    /**
     * A player destroyed an enemy of `kind` at (x, y): its own small effect. A syntax bug drops a few code
     * characters, a race condition splits in two halves that slide apart, a hallucination fades out as a
     * ghost that rises.
     */
    fx.kill = (kind, x, y) => {
      if (kind === 'bug') {
        const look = KIND_LOOK.bug;
        for (let i = 0; i < 3; i++) {
          add({ x: x - 3 + i * 3, y, vx: (i - 1) * 12, vy: -20 - random() * 15, g: 160, life: LIMITS.killSeconds, color: look.colors[i % 2], glyph: Math.floor(random() * GLYPHS.length) });
        }
        return;
      }
      if (fx.kills.length >= LIMITS.killsAtOnce) fx.kills.shift();
      fx.kills.push({ kind, x, y, t: 0 });
    };

    /** Forget every effect: a new stage or a new game. */
    fx.clear = () => { fx.particles = []; fx.hits = []; fx.kills = []; fx.trails.clear(); };

    /** A player's next ship is in: its old hit effect is gone (it already ended; this makes it sure). */
    fx.respawn = (player) => { fx.hits = fx.hits.filter((h) => h.player !== player); };

    /** Move the effects by dt seconds. `game` gives the divers for the trails and the calm. */
    fx.update = (dt, game) => {
      for (const p of fx.particles) {
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= p.g ? 1 : 0.96;
        p.age += dt;
      }
      fx.particles = fx.particles.filter((p) => p.age < p.life);
      for (const k of fx.kills) k.t += dt;
      fx.kills = fx.kills.filter((k) => k.t < LIMITS.killSeconds);
      for (const h of fx.hits) h.t += dt;
      fx.hits = fx.hits.filter((h) => h.t < LIMITS.hitSeconds);
      if (!game) return;
      const divers = game.enemies.filter((e) => BB.DIVING.has(e.state));
      fx.level = calm(divers.length, fx.attract);
      fx.divers = divers.length;
      const seen = new Set();
      for (const e of divers) {
        if (e.kind !== 'moth') continue;
        seen.add(e.id);
        const list = fx.trails.get(e.id) || [];
        list.unshift({ x: e.x, y: e.y, angle: e.angle });
        list.length = Math.min(list.length, LIMITS.trailCopies * LIMITS.trailGap + 1);
        fx.trails.set(e.id, list);
      }
      for (const id of fx.trails.keys()) if (!seen.has(id)) fx.trails.delete(id);
    };

    /** The trail images to draw now: [{ x, y, angle, alpha }]. Empty when the screen is busy or in the demo. */
    fx.trailImages = (enemy) => {
      if (fx.attract || fx.divers > LIMITS.trailMaxDivers) return [];
      const list = fx.trails.get(enemy.id);
      if (!list) return [];
      const out = [];
      for (let i = 1; i <= LIMITS.trailCopies; i++) {
        const p = list[i * LIMITS.trailGap];
        if (p) out.push({ ...p, alpha: LIMITS.trailAlpha[i - 1] * Math.max(fx.level, 0.6) });
      }
      return out;
    };

    return fx;
  }

  // ------------------------------------------------------------- drawing (browser only)

  const baked = new Map();
  /** One glyph in one color, drawn once to a small canvas. */
  function glyphImage(index, color) {
    const key = index + color;
    if (!baked.has(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = 3;
      canvas.height = 5;
      const c = canvas.getContext('2d');
      c.fillStyle = color;
      GLYPHS[index].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') c.fillRect(x, y, 1, 1); }));
      baked.set(key, canvas);
    }
    return baked.get(key);
  }

  /**
   * Clip the decoration to the field less the box around each living ship, so that no effect covers a ship
   * or the room around it. `boxes` are [x, y, w, h]. Call inside ctx.save()/restore().
   */
  function guard(ctx, field, boxes) {
    ctx.beginPath();
    ctx.rect(field.left, -4, field.width, 200);
    for (const [x, y, w, h] of boxes) {
      const g = LIMITS.shipGuard;
      // Each box goes the other way round, so that the nonzero rule cuts it out.
      ctx.moveTo(x - g, y - g);
      ctx.lineTo(x - g, y + h + g);
      ctx.lineTo(x + w + g, y + h + g);
      ctx.lineTo(x + w + g, y - g);
      ctx.closePath();
    }
    ctx.clip();
  }

  /** Draw the particles: squares, and the code characters of a syntax bug's hit. */
  function drawParticles(ctx, fx) {
    for (const p of fx.particles) {
      if (p.glyph >= 0) {
        const fade = 1 - p.age / p.life;
        if (fade < 0.25 && Math.floor(p.age * 30) % 2) continue;   // The last moments: the characters break up.
        ctx.drawImage(glyphImage(p.glyph, p.color), Math.round(p.x) - 1, Math.round(p.y) - 2);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      }
    }
  }

  /**
   * Draw the hit effects that are shapes of the ship: the race condition's two ghosts and the hallucination's
   * glitch slices. `art(hit)` gives { image, slice } canvases of the ship that was hit.
   */
  function drawHits(ctx, fx, art) {
    for (const h of fx.hits) {
      const t = h.t / LIMITS.hitSeconds;          // 0 to 1
      const a = art(h);
      const w = a.image.width;
      const hh = a.image.height;
      const left = Math.round(h.x - w / 2);
      const top = Math.round(h.y - hh / 2);
      if (h.look === 'split') {
        // The one ship tears down the middle, and its halves race apart out of step, with a red torn edge.
        // Two whole copies read as two living ships to fresh readers; two halves of one face do not.
        const half = Math.floor(w / 2);
        const tl = Math.min(1, t * 1.3);                       // The left half goes first...
        const tr = Math.max(0, Math.min(1, t * 1.3 - 0.25));   // ...and the right half lags: out of step.
        const drift = h.away * Math.round(5 * t * h.scale);    // A lost half of a dual fighter goes the other way.
        // Each half tips outward and sinks as it goes, so neither stands up like a whole ship.
        const parts = [
          { sx: 0, sw: half, side: -1, p: tl, edge: half - 1 },
          { sx: half, sw: w - half, side: 1, p: tr, edge: 0 },
        ];
        ctx.globalAlpha = LIMITS.ghostAlpha * (1 - t) ** 1.5;
        for (const part of parts) {
          const cx = left + part.sx + part.sw / 2 + part.side * Math.round((1 + 11 * part.p) * h.scale) + drift;
          const cy = top + hh / 2 + Math.round(6 * part.p * h.scale);
          ctx.save();
          ctx.translate(Math.round(cx), Math.round(cy));
          ctx.rotate(part.side * LIMITS.tearTilt * part.p);
          const x0 = -Math.round(part.sw / 2);
          const y0 = -Math.round(hh / 2);
          ctx.drawImage(a.image, part.sx, 0, part.sw, hh, x0, y0, part.sw, hh);
          // The torn edge: a jagged red line along the cut.
          ctx.fillStyle = LIMITS.tearColor;
          for (let y = 1; y < hh - 1; y++) {
            const jag = (y * 7 + Math.floor(h.seed)) % 3 === 0 ? (part.edge ? -1 : 1) : 0;
            ctx.fillRect(x0 + part.edge + jag, y0 + y, 1, 1);
          }
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      } else if (h.look === 'glitch') {
        // Horizontal slices that jump sideways, then drop out one by one until the ship is gone.
        const slice = 3;
        const amp = Math.round((2 + 6 * t) * h.scale) + 1;   // Wide enough to read at 320 x 180.
        for (let y = 0; y < hh; y += slice) {
          const r = Math.sin(h.seed + y * 12.9898 + Math.floor(h.t * 20) * 78.233) * 43758.5453;
          const noise = r - Math.floor(r);
          if (noise < t * 1.1) continue;            // More slices go as time goes on.
          const dx = Math.round((noise - 0.5) * 2 * amp) + h.away * Math.round(4 * t);
          const image = (y / slice) % 2 ? a.slice : a.image;
          ctx.drawImage(image, 0, y, w, Math.min(slice, hh - y), left + dx, top + y, w, Math.min(slice, hh - y));
        }
      }
    }
  }

  /**
   * Draw the kill effects of race conditions (two halves slide apart) and hallucinations (a pale ghost rises
   * and fades). `art(kind)` gives { image, ghost } canvases of that enemy.
   */
  function drawKills(ctx, fx, art) {
    for (const k of fx.kills) {
      const t = k.t / LIMITS.killSeconds;
      const a = art(k.kind);
      const w = a.image.width;
      const h = a.image.height;
      const left = Math.round(k.x - w / 2);
      const top = Math.round(k.y - h / 2);
      ctx.globalAlpha = (1 - t) * 0.85;
      if (k.kind === 'moth') {
        const half = Math.floor(w / 2);
        const d = Math.round(1 + 6 * t);
        ctx.drawImage(a.image, 0, 0, half, h, left - d, top - Math.round(2 * t), half, h);
        ctx.drawImage(a.image, half, 0, w - half, h, left + half + d, top + Math.round(2 * t), w - half, h);
      } else {
        const sway = Math.round(Math.sin(k.t * 18) * 1.5);
        ctx.globalAlpha = (1 - t) * 0.6;
        ctx.drawImage(a.ghost, left + sway, top - Math.round(8 * t));
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Draw an enemy shot of `kind` at (x, y): a dark edge, the pellet in the shots' own color, the kind's mark. */
  function drawShot(ctx, kind, x, y, clock) {
    const shape = SHOT_SHAPES[kind] || SHOT_SHAPES.bug;
    const [bx, by, bw, bh] = SHOT_BODY;
    ctx.fillStyle = SHOT_COLORS.edge;
    ctx.fillRect(x + bx - 1, y + by - 1, bw + 2, bh + 2);
    // The hallucination's shot shimmers: the pellet and its mark change places, both bright, 6 times a second.
    const swap = kind === 'boss' && Math.floor(clock * 6) % 2 === 1;
    ctx.fillStyle = swap ? SHOT_COLORS.core : SHOT_COLORS.fill;
    ctx.fillRect(x + bx, y + by, bw, bh);
    ctx.fillStyle = swap ? SHOT_COLORS.fill : SHOT_COLORS.core;
    for (const [dx, dy] of shape) ctx.fillRect(x + dx, y + dy, 1, 1);
  }

  BB.EFFECTS = { LIMITS, SHOT_COLORS, SHOT_BODY, SHOT_SHAPES, KIND_LOOK, GLYPHS, calm, createEffects, guard, drawParticles, drawHits, drawKills, drawShot };
})();
