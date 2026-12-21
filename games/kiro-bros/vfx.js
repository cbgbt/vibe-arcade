// vfx.js: the short effects of a Kiro Bros fight that the world has no part in:
// dust puffs, jump rings, hit sparks, speed streaks, trail dots and the
// KO burst. Each one is a few squares drawn at a third of a game pixel (the
// canvas is three times the game size), so they move smoothly and stay crisp.
// game.js adds them from world events; step() runs at the fixed 60 Hz and
// draw() moves them on by `alpha` of a step.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const SCALE = 3;
  const MAX_ITEMS = 160;
  let items = [];

  const rnd = (a, b) => a + Math.random() * (b - a);
  const snap = (v) => Math.round(v * SCALE) / SCALE;

  function add(item) {
    if (items.length >= MAX_ITEMS) items.shift();
    items.push({ life: 0, vx: 0, vy: 0, ...item });
  }

  /** Dust at the feet at (x, y), thrown sideways in `dir` (-1, 0 or 1). */
  function puff(x, y, dir = 0, count = 3, color = '#d9d4e6') {
    for (let i = 0; i < count; i++) {
      add({ kind: 'puff', x: x + rnd(-3, 3), y: y - 1, vx: dir * rnd(0.2, 0.8) + rnd(-0.35, 0.35), vy: rnd(-0.3, -0.05), max: rnd(14, 24), r: rnd(1.4, 2.6), color });
    }
  }

  /** A flat ring that spreads from (x, y): the double jump and the shield break. */
  function ring(x, y, color, radius = 14, max = 16, tall = 0.35) {
    add({ kind: 'ring', x, y, max, r: radius, tall, color });
  }

  /** A star of rays at (x, y); (dx, dy) is the push of the hit, `power` 0 to 1. */
  function spark(x, y, dx, dy, power, color = '#ffffff') {
    const base = Math.atan2(dy, dx);
    const rays = 6 + Math.round(power * 6);
    for (let i = 0; i < rays; i++) {
      const aim = i < rays / 2 ? base + rnd(-0.5, 0.5) : rnd(0, Math.PI * 2);
      add({ kind: 'ray', x, y, a: aim, max: 7 + power * 5, len: 5 + power * 9 + rnd(0, 4), color: i % 3 === 0 ? '#ffe28a' : color });
    }
    add({ kind: 'flash', x, y, max: 5, r: 4 + power * 6, color });
  }

  /** Vertical speed lines behind a fast fall. */
  function streak(x, y) {
    for (let i = -1; i <= 1; i += 2) add({ kind: 'line', x: x + i * 3, y: y - 12, vy: -1.2, max: 8, len: 6, color: '#bfb6e6' });
  }

  /** A fading copy of a body part: the trail of a launch. */
  function dot(x, y, color, r = 3) {
    add({ kind: 'dot', x, y, max: 12, r, color });
  }

  /** The KO: rays and two rings from the edge of the screen where the fighter left. */
  function ko(x, y, color) {
    for (let i = 0; i < 16; i++) add({ kind: 'ray', x, y, a: (i / 16) * Math.PI * 2 + rnd(-0.1, 0.1), max: 24, len: rnd(24, 44), color: i % 2 ? '#ffffff' : color, speed: 3 });
    ring(x, y, '#ffffff', 6, 26, 1);
    ring(x, y, color, 3, 36, 1);
    for (let i = 0; i < 18; i++) {
      const a = rnd(0, Math.PI * 2);
      const v = rnd(0.8, 3);
      add({ kind: 'puff', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: rnd(20, 40), r: rnd(1.5, 3), color });
    }
  }

  function step() {
    for (const it of items) {
      it.x += it.vx;
      it.y += it.vy;
      if (it.kind === 'puff') { it.vx *= 0.94; it.vy *= 0.96; }
      it.life += 1;
    }
    items = items.filter((it) => it.life < it.max);
  }

  function clear() { items = []; }

  function rect(ctx, x, y, w, h) {
    ctx.fillRect(snap(x), snap(y), w, h);
  }

  function draw(ctx, alpha) {
    for (const it of items) {
      const t = (it.life + alpha) / it.max;
      const x = it.x + it.vx * alpha;
      const y = it.y + it.vy * alpha;
      ctx.fillStyle = it.color;
      if (it.kind === 'puff') {
        const r = it.r * (0.6 + t * 0.9);
        ctx.globalAlpha = 0.85 * (1 - t) ** 1.3;
        rect(ctx, x - r, y - r / 2, r * 2, r);
        rect(ctx, x - r / 2, y - r, r, r * 2);
      } else if (it.kind === 'ring') {
        const r = it.r * (1 - (1 - t) ** 2);
        ctx.globalAlpha = 1 - t;
        const n = Math.max(12, Math.round(r * 2));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          rect(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r * it.tall, 1, 1);
        }
      } else if (it.kind === 'ray') {
        const reach = it.len * (1 - (1 - t) ** 2.2) * (it.speed ? 1.4 : 1);
        const tail = reach * Math.min(1, t * 2.2);
        ctx.globalAlpha = 1 - t * t;
        for (let d = tail; d <= reach; d += 1) rect(ctx, x + Math.cos(it.a) * d, y + Math.sin(it.a) * d, 1, 1);
      } else if (it.kind === 'flash') {
        ctx.globalAlpha = 1 - t;
        const r = it.r * (0.5 + t * 0.5);
        rect(ctx, x - r, y - r / 3, r * 2, (r * 2) / 3);
        rect(ctx, x - r / 3, y - r, (r * 2) / 3, r * 2);
      } else if (it.kind === 'line') {
        ctx.globalAlpha = 0.7 * (1 - t);
        rect(ctx, x, y, 1, it.len);
      } else if (it.kind === 'dot') {
        ctx.globalAlpha = 0.45 * (1 - t);
        const r = it.r * (1 - t * 0.6);
        rect(ctx, x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  KB.vfx = { puff, ring, spark, streak, dot, ko, step, draw, clear, snap, SCALE };
})();
