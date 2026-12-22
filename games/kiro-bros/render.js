// render.js: draws a Kiro Bros fight: the editor background (two parallax
// layers of code) and stage, the fighters, projectiles, markers for a fighter
// off screen, and the HUD. The canvas is three times the game size (game.js),
// so positions snap to a third of a game pixel. A fighter's frame is its
// sprite with the legs posed; the body is squashed, leaned and turned by
// values that ease toward a target of the state (update(), once a step).
// It reads the world and never changes it.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const W = Kit.WIDTH;
  const H = Kit.HEIGHT;
  const SPRITE_W = 14;
  const SPRITE_H = 18;
  const PURPLE = '#9046ff';
  const whitePalettes = {};
  const TOKEN_COLORS = ['#3b2a6e', '#2f4a7a', '#47306e', '#2a5a5a', '#5a3a6a'];

  const snap = KB.vfx.snap;
  const rnd = Kit.random;

  const makeCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    return [c, g];
  };

  // ------------------------------------------------------------- background

  const LINE_H = 9;
  const LINES = 22;
  const FAR_BLOCKS = 16;
  const MARGIN = 40;
  const GUTTER_LINES = 99;
  const MOTES = Array.from({ length: 16 }, () => ({ x: rnd(0, W), y: rnd(0, H), vx: rnd(-2, 2), vy: rnd(-9, -3), phase: rnd(0, 6.28), big: rnd(0, 1) > 0.7 }));

  const [farLayer, farCtx] = makeCanvas(W + MARGIN * 2, H);
  for (let i = 0; i < FAR_BLOCKS; i++) {
    farCtx.fillStyle = i % 2 ? '#1a1332' : '#171030';
    farCtx.fillRect(Math.floor(rnd(0, W + MARGIN * 2 - 30)), Math.floor(rnd(0, H - 20)), 20 + Math.floor(rnd(0, 40)), 10 + Math.floor(rnd(0, 36)));
  }
  const [midLayer, midCtx] = makeCanvas(W + MARGIN * 2, LINES * LINE_H);
  for (let i = 0; i < LINES; i++) {
    let x = 22 + Math.floor(rnd(0, 3)) * 8;
    const count = 3 + Math.floor(rnd(0, 4));
    for (let t = 0; t < count; t++) {
      const width = 8 + Math.floor(rnd(0, 26));
      midCtx.fillStyle = TOKEN_COLORS[Math.floor(rnd(0, TOKEN_COLORS.length))];
      midCtx.fillRect(x, i * LINE_H + 2, width, 3);
      x += width + 4;
    }
  }
  const [gutter, gutterCtx] = makeCanvas(18, GUTTER_LINES * LINE_H);
  for (let i = 0; i < GUTTER_LINES; i++) Kit.text(gutterCtx, String(i + 1), 15, i * LINE_H + 1, { color: '#3a2d63', align: 'right' });
  const [vignette, vignetteCtx] = makeCanvas(W, H);
  {
    const g = vignetteCtx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 200);
    g.addColorStop(0, 'rgb(0 0 0 / 0%)');
    g.addColorStop(1, 'rgb(4 0 12 / 55%)');
    vignetteCtx.fillStyle = g;
    vignetteCtx.fillRect(0, 0, W, H);
  }

  /** Tile `layer` (as high as `period`) down the screen, moved up by `scroll` pixels. */
  function tileDown(ctx, layer, period, scroll, x) {
    const y = -(scroll % period);
    for (let at = y; at < H; at += period) ctx.drawImage(layer, snap(x), snap(at));
  }

  /** Draw the editor: dark bands, two layers of faint code that scroll at their own speeds, motes, a gutter of line numbers. */
  function background(ctx, time, camX = 0, camY = 0) {
    ctx.fillStyle = '#120d20';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#17112a';
    ctx.fillRect(0, 60, W, 60);
    tileDown(ctx, farLayer, H, time * 3 - camY * 0.05, -MARGIN + camX * 0.1);
    tileDown(ctx, midLayer, LINES * LINE_H, time * 6 - camY * 0.1, -MARGIN + camX * 0.25);
    ctx.fillStyle = '#b58cff';
    MOTES.forEach((m) => {
      const x = (((m.x + time * m.vx + camX * 0.5) % W) + W) % W;
      const y = (((m.y + time * m.vy) % H) + H) % H;
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(time * 2 + m.phase);
      ctx.fillRect(snap(x), snap(y), m.big ? 2 : 1, m.big ? 2 : 1);
    });
    ctx.globalAlpha = 1;
    ctx.drawImage(vignette, 0, 0);
    ctx.fillStyle = '#0d0918';
    ctx.fillRect(0, 0, 18, H);
    ctx.fillRect(W - 14, 0, 14, H);
    ctx.fillStyle = '#251a45';
    ctx.fillRect(18, 0, 1, H);
    tileDown(ctx, gutter, GUTTER_LINES * LINE_H, time * 6, 0);
  }

  // ------------------------------------------------------------- stage

  const stageCache = new Map();

  function tileBlock(g, x0, y0, x1, y1) {
    g.fillStyle = '#251a45';
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let y = y0; y < y1; y += 8) {
      for (let x = x0; x < x1; x += 8) {
        const odd = ((x - x0) / 8 + (y - y0) / 8) % 2 === 0;
        g.fillStyle = odd ? '#2c2052' : '#271c4a';
        g.fillRect(x, y, Math.min(8, x1 - x), Math.min(8, y1 - y));
        g.fillStyle = '#1c1338';
        g.fillRect(x, y, Math.min(8, x1 - x), 1);
        g.fillRect(x, y, 1, Math.min(8, y1 - y));
        if ((x * 7 + y * 13) % 5 === 0) {
          g.fillStyle = '#3c2d70';
          g.fillRect(x + 2, y + 3, 3, 1);
        }
      }
    }
  }

  function drawSolid(g, s) {
    tileBlock(g, s.x0, s.y0, s.x1, s.y1);
    g.fillStyle = '#0d0918';
    g.fillRect(s.x0 - 1, s.y0, 1, s.y1 - s.y0);
    g.fillRect(s.x1, s.y0, 1, s.y1 - s.y0);
    g.fillStyle = '#6a35c4';
    g.fillRect(s.x0, s.y0 + 2, s.x1 - s.x0, 2);
    g.fillStyle = '#b58cff';
    g.fillRect(s.x0, s.y0, s.x1 - s.x0, 2);
    g.fillStyle = '#e4d2ff';
    for (let x = s.x0 + 3; x < s.x1 - 3; x += 11) g.fillRect(x + ((x * 5) % 4), s.y0, 2, 1);
    for (let x = s.x0 + 2; x < s.x1 - 6; x += 9) {
      const len = 2 + ((x * 11) % 6);
      g.fillStyle = '#1f1540';
      g.fillRect(x, s.y1, 4, len);
      g.fillStyle = '#170f30';
      g.fillRect(x + 1, s.y1 + len, 2, 2);
    }
    g.fillStyle = '#4a2a8a';
    g.fillRect(s.x0, s.y1 - 2, s.x1 - s.x0, 2);
  }

  function drawTab(g, p) {
    const w = p.x1 - p.x0;
    g.fillStyle = 'rgb(0 0 0 / 30%)';
    g.fillRect(p.x0 + 2, p.y + 10, w - 2, 2);
    g.fillStyle = '#241848';
    g.fillRect(p.x0 + 3, p.y + 9, 2, 3);
    g.fillRect(p.x1 - 5, p.y + 9, 2, 3);
    g.fillStyle = '#3a2a70';
    g.fillRect(p.x0, p.y, w, 9);
    g.fillStyle = '#2f2260';
    g.fillRect(p.x0, p.y + 7, w, 2);
    g.fillStyle = '#c9a8ff';
    g.fillRect(p.x0, p.y, w, 2);
    g.fillStyle = '#7a52d0';
    g.fillRect(p.x0, p.y + 2, w, 1);
    g.fillStyle = '#9046ff';
    g.fillRect(p.x0, p.y, 2, 9);
    Kit.text(g, p.label.replace('requirements', 'reqs'), Math.round((p.x0 + p.x1) / 2), p.y + 3, { color: '#a58ae0', align: 'center' });
  }

  function stageArt(st) {
    let entry = stageCache.get(st.id);
    if (!entry) {
      const [c, g] = makeCanvas(W, H);
      st.solids.forEach((s) => drawSolid(g, s));
      st.platforms.forEach((p) => drawTab(g, p));
      entry = c;
      stageCache.set(st.id, c);
    }
    return entry;
  }

  /** Draw the stage: its cached art, a light running along each top edge, the ledge lamps and the respawn platform. */
  function stage(ctx, st, world, time = 0) {
    ctx.drawImage(stageArt(st), 0, 0);
    ctx.fillStyle = '#ffffff';
    st.solids.forEach((s) => {
      const span = s.x1 - s.x0;
      const x = s.x0 + ((time * 40) % (span + 20)) - 10;
      ctx.globalAlpha = 0.5 + 0.2 * Math.sin(time * 6);
      ctx.fillRect(snap(Math.max(s.x0, x)), s.y0, Math.max(0, Math.min(8, s.x1 - Math.max(s.x0, x), x + 8 - s.x0)), 1);
    });
    ctx.globalAlpha = 1;
    st.ledges.forEach((l) => {
      const busy = world.fighters.some((f) => f.ledge === l);
      ctx.fillStyle = busy ? '#ff5a5a' : '#ffcf3f';
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(time * 5 + l.x);
      ctx.fillRect(l.x + (l.side < 0 ? -2 : 1), l.y - 1, 1, 2);
    });
    ctx.globalAlpha = 1;
    world.plats.forEach((p) => {
      const w = p.x1 - p.x0;
      const fading = p.life < 40 && p.life % 6 < 3;
      ctx.fillStyle = 'rgb(255 207 63 / 18%)';
      ctx.fillRect(p.x0 - 2, p.y - 6, w + 4, 6);
      ctx.fillStyle = fading ? '#ffffff' : '#ffcf3f';
      ctx.fillRect(p.x0, p.y, w, 3);
      ctx.fillStyle = '#7a5a10';
      ctx.fillRect(p.x0 + 2, p.y + 3, w - 4, 1);
      ctx.fillStyle = '#fff2b0';
      ctx.fillRect(snap(p.x0 + ((time * 30) % w)), p.y, 3, 1);
    });
  }

  // ------------------------------------------------------------- fighters

  const frames = new Map();
  const anims = new WeakMap();
  const HALF = SPRITE_W / 2;
  const KINDS = {
    stand: { l: 0, r: 0 },
    run0: { l: 1, r: -1 },
    run1: { l: 0, r: 0, liftR: true },
    run2: { l: -1, r: 1 },
    run3: { l: 0, r: 0, liftL: true },
    up: { l: 1, r: -1, tuck: true },
    down: { l: -1, r: 1 },
  };
  const RUN_CYCLE = ['run0', 'run1', 'run2', 'run3'];

  /** Return the rows of `sprite` with the legs (its last three rows) posed as `kind`. */
  function posed(rows, kind) {
    const k = KINDS[kind];
    const n = rows.length;
    return rows.map((row, r) => {
      if (r < n - 3) return row;
      const out = Array(SPRITE_W).fill('.');
      for (let c = 0; c < SPRITE_W; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        const left = c < HALF;
        const last = r === n - 1 || (r === n - 2 && rows[n - 1].replace(/\./g, '') === '');
        if (last && ((left && k.liftL) || (!left && k.liftR) || k.tuck)) continue;
        const to = c + (left ? k.l : k.r);
        if (to >= 0 && to < SPRITE_W) out[to] = ch;
      }
      return out.join('');
    });
  }

  /** Return the cached canvas of a fighter's frame. */
  function frame(sprite, id, alt, whiteMode, kind) {
    const key = `${id}|${alt}|${whiteMode}|${kind}`;
    let c = frames.get(key);
    if (!c) {
      const palette = whiteMode ? white(sprite) : alt ? sprite.alt : sprite.palette;
      const pair = makeCanvas(SPRITE_W, SPRITE_H);
      Kit.sprite(pair[1], posed(sprite.rows, kind), palette, 0, 0, 1, false);
      c = pair[0];
      frames.set(key, c);
    }
    return c;
  }

  function white(sprite) {
    if (!whitePalettes[sprite.color]) {
      whitePalettes[sprite.color] = Object.fromEntries(Object.keys(sprite.palette).map((k) => [k, '#ffffff']));
    }
    return whitePalettes[sprite.color];
  }

  function animOf(f) {
    let a = anims.get(f);
    if (!a) {
      a = { phase: Math.random() * 6, run: 0, sx: 1, sy: 1, lean: 0, turn: f.face, rot: 0, spin: 0, kind: 'stand', drop: 0, trail: [], dx: 0, dy: 0, limbs: null, limbsPrev: null, sw: [[], []], pose: null };
      anims.set(f, a);
    }
    return a;
  }

  /** Move the animation of every fighter on by one step: the targets come from the state, the values ease toward them. */
  function update(world) {
    world.fighters.forEach((f) => {
      const a = animOf(f);
      a.phase += 0.045;
      let tsx = 1 + 0.015 * Math.sin(a.phase * 2);
      let tsy = 1 - 0.03 * Math.sin(a.phase * 2);
      let lean = 0;
      let kind = 'stand';
      let ease = 0.3;
      let rot = 0;
      let drop = 0;
      let tdx = 0;
      let tdy = 0;
      let ghost = false;
      a.limbsPrev = a.limbs;
      a.pose = null;
      const moving = f.grounded && f.state === 'idle' && Math.abs(f.vx) > 0.3;
      if (moving) {
        a.run += Math.abs(f.vx) * 0.16;
        kind = RUN_CYCLE[Math.floor(a.run) % 4];
        lean = 1.5 * Math.sign(f.vx);
        tsy = 0.96 + 0.04 * Math.abs(Math.sin(a.run * Math.PI));
        tsx = 1.03;
      } else {
        a.run = 0;
      }
      switch (f.state) {
        case 'idle':
          if (f.crouch) { tsx = 1.15; tsy = 0.78; }
          break;
        case 'jumpsquat': tsx = 1.18; tsy = 0.74; ease = 0.5; break;
        case 'air':
          kind = f.vy < 0 ? 'up' : 'down';
          tsx = f.vy < 0 ? 0.9 : 0.96;
          tsy = f.vy < 0 ? 1.14 : 1.05;
          lean = f.vx * 1.2;
          break;
        case 'landlag': tsx = 1.16; tsy = 0.8; ease = 0.5; break;
        case 'attack':
        case 'ledgeclimb': {
          const p = KB.anim.pose(f);
          if (!p && f.state === 'ledgeclimb') { tsy = 0.95; kind = 'run1'; }
          if (p) {
            a.pose = p;
            ({ sx: tsx, sy: tsy, lean } = p.body);
            tdx = p.body.dx;
            tdy = p.body.dy;
            rot = p.body.rot % (Math.PI * 2);
            kind = f.mt < p.from ? 'run1' : 'run0';
            ease = 0.7;
            if (p.row.ghost) ghost = true;
          }
          break;
        }
        case 'shield': tsx = 1.04; tsy = 0.9; break;
        case 'wavedash': kind = 'down'; tsx = 1.4; tsy = 0.52; lean = 5 * (Math.sign(f.vx) || f.face); ease = 0.55; break;
        case 'roll': rot = (f.t / 30) * Math.PI * 2 * f.rollDir; kind = 'up'; tsx = 0.9; tsy = 0.9; break;
        case 'spotdodge': tsx = 0.85; tsy = 1; break;
        case 'airdodge': rot = (f.t / 26) * Math.PI * 2 * f.face; kind = 'up'; break;
        case 'hitstun':
          kind = 'down';
          if (f.hitstun > 8) { a.spin += (Math.min(0.45, Math.hypot(f.vx, f.vy) * 0.12)) * f.face * -1; rot = a.spin; } else { a.spin = 0; lean = -3 * f.face; }
          break;
        case 'down': tsx = 1.3; tsy = 0.55; drop = 0; break;
        case 'shieldbreak': rot = Math.sin(f.t * 0.2) * 0.25; tsx = 0.95; tsy = 1.02; break;
        case 'ledge': tsx = 1; tsy = 1; lean = 1; kind = 'down'; break;
        default: break;
      }
      if (f.state !== 'hitstun') a.spin = 0;
      a.sx += (tsx - a.sx) * ease;
      a.sy += (tsy - a.sy) * ease;
      a.lean += (lean - a.lean) * (a.pose ? 0.7 : 0.3);
      a.rot = a.pose ? rot : a.rot + (rot - a.rot) * (f.state === 'hitstun' ? 1 : 0.5);
      a.dx += (tdx - a.dx) * 0.7;
      a.dy += (tdy - a.dy) * 0.7;
      a.limbs = a.pose ? a.pose.limbs : null;
      trackSwoosh(f, a);
      a.turn += (f.face - a.turn) * 0.4;
      if (Math.abs(f.face - a.turn) < 0.05) a.turn = f.face;
      a.kind = kind;
      if (f.state === 'wavedash' || ghost) { a.trail.unshift({ x: f.x, y: f.y, sx: a.sx, sy: a.sy, lean: a.lean, turn: a.turn, kind }); if (a.trail.length > 5) a.trail.pop(); }
      else if (a.trail.length) a.trail.pop();
      a.drop = drop;
    });
  }

  /** Return the y of the floor under fighter `f` and the world, or null. */
  function floorUnder(world, f) {
    let best = null;
    const test = (x0, x1, y) => {
      if (f.x + 3 > x0 && f.x - 3 < x1 && y >= f.y - 1 && (best === null || y < best)) best = y;
    };
    world.stage.solids.forEach((s) => test(s.x0, s.x1, s.y0));
    world.stage.platforms.forEach((p) => test(p.x0, p.x1, p.y));
    world.plats.forEach((p) => test(p.x0, p.x1, p.y));
    return best;
  }

  function drawRing(ctx, cx, cy, r, color, alpha) {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    const n = Math.round(r * 3);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      ctx.fillRect(snap(cx + Math.cos(t) * r), snap(cy + Math.sin(t) * r), 1, 1);
    }
  }

  // ------------------------------------------------------------- limbs, weapons, swooshes

  const STYLES = {
    ghosty: (p) => ({ fill: p.W, shade: p.S, line: p.O, width: 3.4, hand: 'blob', glove: p.W, swoosh: '#e8dcff' }),
    spec: (p) => ({ fill: p.W, shade: p.B, line: p.O, width: 2.2, hand: 'glove', glove: '#ffffff', swoosh: '#9fd0ff' }),
    hook: (p) => ({ fill: p.T, shade: p.D, line: p.O, width: 2.6, hand: 'claw', glove: p.T, swoosh: '#7afff2' }),
    conductor: (p) => ({ fill: p.K, shade: '#b58cff', line: p.O, width: 2.6, hand: 'glove', glove: p.W, swoosh: '#ffcf3f' }),
  };
  const style = (f, sprite) => STYLES[f.char.id](f.alt ? sprite.alt : sprite.palette);

  /** Draw a thick line of square dots from (x0, y0) to (x1, y1). */
  function dotLine(ctx, x0, y0, x1, y1, w, color) {
    ctx.fillStyle = color;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      ctx.fillRect(snap(x0 + (x1 - x0) * t - w / 2), snap(y0 + (y1 - y0) * t - w / 2), w, w);
    }
  }

  /** Return the limbs of the fighter between the last step and this one. */
  function limbsAt(a, alpha) {
    const cur = a.limbs;
    const prev = a.limbsPrev;
    if (!prev || prev.length !== cur.length || alpha >= 1) return cur;
    return cur.map((l, i) => {
      const p = prev[i];
      const out = { ...l };
      ['ox', 'oy', 'tx', 'ty', 'hx', 'hy', 'ext'].forEach((k) => { out[k] = p[k] + (l[k] - p[k]) * alpha; });
      return out;
    });
  }

  function drawLimbs(ctx, f, a, x, y, alpha, st) {
    const bx = x + a.dx + a.lean * 0.1;
    const by = y + a.dy;
    limbsAt(a, alpha).forEach((l) => {
      if (l.ext < 0.05) return;
      const lean = (a.lean * -l.oy) / SPRITE_H;
      const sx = bx + l.ox + lean;
      const sy = by + l.oy;
      const hx = bx + l.hx + lean * 0.6;
      const hy = by + l.hy;
      const tx = bx + l.tx + lean * 0.6;
      const ty = by + l.ty;
      ctx.save();
      ctx.globalAlpha = Math.min(1, l.ext * 1.4);
      const dx = hx - sx;
      const dy = hy - sy;
      const len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len;
      let ny = dx / len;
      if (ny < 0 || (Math.abs(ny) < 0.3 && nx * f.face > 0)) { nx = -nx; ny = -ny; }
      const bend = l.spin ? 0 : Math.max(0, 1 - len / 15) * 3.2;
      const ex = (sx + hx) / 2 + nx * bend;
      const ey = (sy + hy) / 2 + ny * bend;
      const w = l.kind === 'leg' ? st.width + 0.8 : st.width;
      dotLine(ctx, sx, sy, ex, ey, w + 1.4, st.line);
      dotLine(ctx, ex, ey, hx, hy, w + 1.4, st.line);
      dotLine(ctx, sx, sy, ex, ey, w, st.fill);
      dotLine(ctx, ex, ey, hx, hy, w, st.fill);
      dotLine(ctx, sx, sy + 0.6, ex, ey + 0.6, Math.max(1, w * 0.35), st.shade);
      dotLine(ctx, ex, ey + 0.6, hx, hy + 0.6, Math.max(1, w * 0.35), st.shade);
      if (l.kind === 'leg' && !l.prop) {
        ctx.fillStyle = st.line;
        ctx.fillRect(snap(hx - 2.4), snap(hy - 1.6), 5, 3.4);
        ctx.fillStyle = st.shade;
        ctx.fillRect(snap(hx - 1.6), snap(hy - 1), 3.6, 1.6);
      } else {
        if (l.weapon) drawWeapon(ctx, f.char.id, hx, hy, tx, ty, st);
        drawHand(ctx, st, hx, hy, tx - sx, ty - sy);
      }
      const u = { ox: sx, oy: sy, hx, hy, tx, ty, face: f.face, mt: f.mt, from: l.from, to: l.to, idx: l.idx, scale: l.pscale };
      if (l.prop && (l.spin || f.mt >= KB.anim.strikeStart(l.from) - 1)) KB.props.draw(ctx, l.prop, u);
      if (a.pose.row.text && l.idx === 0) KB.props.word(ctx, a.pose.row.text, u, a.pose.row.tc);
      ctx.restore();
    });
  }

  function drawHand(ctx, st, x, y, dx, dy) {
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    ctx.fillStyle = st.line;
    ctx.fillRect(snap(x - 2.3), snap(y - 2.3), 4.6, 4.6);
    ctx.fillStyle = st.glove;
    ctx.fillRect(snap(x - 1.6), snap(y - 1.6), 3.2, 3.2);
    if (st.hand === 'claw') {
      [[2.6, 0], [3.8, 1.4], [3.2, 3]].forEach(([along, side]) => {
        ctx.fillStyle = '#0b6b5e';
        ctx.fillRect(snap(x + ux * along - uy * side - 1.3), snap(y + uy * along + ux * side - 1.3), 2.6, 2.6);
        ctx.fillStyle = '#d9dce6';
        ctx.fillRect(snap(x + ux * along - uy * side - 0.7), snap(y + uy * along + ux * side - 0.7), 1.4, 1.4);
      });
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha *= 0.6;
      ctx.fillRect(snap(x - 1.2), snap(y - 1.2), 1, 1);
      ctx.globalAlpha /= 0.6;
    }
  }

  function drawWeapon(ctx, id, hx, hy, tx, ty, st) {
    const len = Math.hypot(tx - hx, ty - hy) || 1;
    const ux = (tx - hx) / len;
    const uy = (ty - hy) / len;
    if (id === 'spec') {
      dotLine(ctx, hx - ux * 2, hy - uy * 2, tx, ty, 3, '#7a5a10');
      dotLine(ctx, hx - ux * 2, hy - uy * 2, tx - ux * 2.5, ty - uy * 2.5, 1.8, '#ffd24a');
      dotLine(ctx, tx - ux * 2.5, ty - uy * 2.5, tx - ux * 0.8, ty - uy * 0.8, 1.8, '#f2c28b');
      dotLine(ctx, tx - ux * 0.8, ty - uy * 0.8, tx, ty, 1.4, '#2a2a3a');
      dotLine(ctx, hx - ux * 3.4, hy - uy * 3.4, hx - ux * 2.4, hy - uy * 2.4, 2.2, '#ff8fd0');
    } else {
      dotLine(ctx, hx, hy, tx, ty, 2.2, '#2a0f4a');
      dotLine(ctx, hx, hy, tx, ty, 1.1, '#f7f2ff');
      ctx.fillStyle = '#2a0f4a';
      ctx.fillRect(snap(tx - 1.6), snap(ty - 1.6), 3.2, 3.2);
      ctx.fillStyle = '#ffcf3f';
      ctx.fillRect(snap(tx - 1), snap(ty - 1), 2, 2);
    }
  }

  /** Remember where the limbs' tips and bases were in the last steps of a strike, for the swoosh. */
  function trackSwoosh(f, a) {
    const p = a.pose;
    a.sw.forEach((list, i) => {
      const l0 = p && p.limbs[i];
      const live = l0 && !l0.spin && l0.ext > 0.6 && f.mt >= p.strike && f.mt <= l0.to + 4;
      if (live) {
        [-2 / 3, -1 / 3, 0].forEach((back) => {
          const l = KB.anim.pose({ ...f, mt: Math.max(0, f.mt + back) }).limbs[i];
          const ix = l.weapon ? l.hx : l.ox + (l.tx - l.ox) * 0.45;
          const iy = l.weapon ? l.hy : l.oy + (l.ty - l.oy) * 0.45;
          list.unshift({ tx: f.x + l.tx, ty: f.y + l.ty, ix: f.x + ix, iy: f.y + iy });
        });
      } else if (list.length) { list.pop(); list.pop(); list.pop(); }
      while (list.length > 15) list.pop();
    });
  }

  /** Draw the crescents that the limbs of a strike left behind: the swoosh follows the arc of the hit. */
  function drawSwooshes(ctx, a, st) {
    a.sw.forEach((list) => {
      for (let j = 0; j < list.length - 1; j++) {
        const p = list[j];
        const q = list[j + 1];
        ctx.fillStyle = st.swoosh;
        ctx.globalAlpha = 0.7 * (1 - j / list.length);
        ctx.beginPath();
        ctx.moveTo(p.ix, p.iy);
        ctx.lineTo(p.tx, p.ty);
        ctx.lineTo(q.tx, q.ty);
        ctx.lineTo(q.ix, q.iy);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.8 * (1 - j / list.length);
        dotLine(ctx, p.tx, p.ty, q.tx, q.ty, 1.2, '#ffffff');
      }
    });
    ctx.globalAlpha = 1;
  }

  /** Things that belong to one move: the shock ring, orbiting pages, the helix, the rope, the page, the glint. */
  function drawExtras(ctx, f, a, x, y, alpha, time) {
    const id = f.char.id;
    const p = a.pose;
    const mt = f.mt;
    const limb = a.limbs[0];
    ctx.save();
    if (f.moveName === 'special' && id === 'conductor' && mt >= p.from) {
      KB.activeHitsOf(f).forEach((hb) => {
        const r = hb.r;
        drawRing(ctx, f.x, f.y - 8, r, '#ffcf3f', 0.9);
        drawRing(ctx, f.x, f.y - 8, Math.max(2, r - 3), '#ffffff', 0.6);
        ctx.fillStyle = '#ffcf3f';
        ctx.globalAlpha = 0.8;
        for (let d = -r; d <= r; d += 3) ctx.fillRect(snap(f.x + d), f.y - 1 - ((d * 7) % 3), 1, 1);
      });
    }
    if (f.moveName === 'upspecial' && id === 'spec' && mt >= 4 && mt <= 32) {
      for (let i = 0; i < 4; i++) {
        const t = mt * 0.42 + (i * Math.PI) / 2;
        const px = f.x + Math.cos(t) * 14;
        const py = f.y - 14 + Math.sin(t) * 6;
        const front = Math.sin(t) > 0;
        ctx.globalAlpha = front ? 1 : 0.6;
        ctx.fillStyle = '#1e4fa8';
        ctx.fillRect(snap(px - 3.2), snap(py - 4.2), 6.4, 8.4);
        ctx.fillStyle = '#f4f8ff';
        ctx.fillRect(snap(px - 2.4), snap(py - 3.4), 4.8, 6.8);
        ctx.fillStyle = '#7fb0f2';
        ctx.fillRect(snap(px - 1.6), snap(py - 2), 3.2, 1);
        ctx.fillRect(snap(px - 1.6), snap(py), 3.2, 1);
      }
    }
    if (f.moveName === 'upspecial' && id === 'ghosty' && mt >= 3) {
      for (let i = 0; i < 10; i++) {
        const hx = f.x + Math.sin(mt * 0.5 - i * 0.7) * (4 + i * 0.5);
        const hy = f.y - 2 + i * 2.6;
        ctx.globalAlpha = 0.85 * (1 - i / 10);
        ctx.fillStyle = i % 2 ? '#9d6bff' : '#f2ecff';
        ctx.fillRect(snap(hx - 1), snap(hy - 1), 2.4 - i * 0.1, 2.4 - i * 0.1);
      }
    }
    if (f.moveName === 'upspecial' && id === 'hook' && mt >= 5 && mt <= 30) {
      const hx = x + limb.tx;
      const hy = y + limb.ty;
      const target = f.tether ? { x: f.tether.x, y: f.tether.y } : { x: hx + f.face * 4, y: hy - 22 };
      ctx.globalAlpha = mt > 25 ? 1 - (mt - 25) / 6 : 1;
      dotLine(ctx, hx, hy, target.x, target.y, 1, '#d9dce6');
      dotLine(ctx, hx, hy + 0.6, target.x, target.y + 0.6, 1, '#0b6b5e');
      [[0, 0], [1.4, 1.2], [0.8, 2.6]].forEach(([ox, oy]) => {
        ctx.fillStyle = '#d9dce6';
        ctx.fillRect(snap(target.x + ox * f.face - 1), snap(target.y - oy - 1), 2.2, 2.2);
      });
    }
    if (f.moveName === 'special' && id === 'spec' && mt < p.from + 1) {
      const t = mt / p.from;
      const px = x + limb.hx + f.face * 2;
      const py = y + limb.hy - 7 - Math.sin(t * Math.PI) * 2;
      ctx.globalAlpha = Math.min(1, mt / 3);
      ctx.fillStyle = '#1e4fa8';
      ctx.fillRect(snap(px - 3.2), snap(py - 4.2), 6.4, 8.4);
      ctx.fillStyle = '#f4f8ff';
      ctx.fillRect(snap(px - 2.4), snap(py - 3.4), 4.8, 6.8);
      ctx.fillStyle = '#7fb0f2';
      ctx.fillRect(snap(px - 1.6), snap(py - 2), 3.2, 1);
      ctx.fillRect(snap(px - 1.6), snap(py), 3.2, 1);
    }
    if (f.moveName === 'detonate' && mt >= 3 && mt <= 8) {
      const cx = x + limb.tx;
      const cy = y + limb.ty;
      const t = (mt - 3) / 5;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = '#fff27a';
      for (let i = 0; i < 6; i++) {
        const an = (i / 6) * Math.PI * 2 + 0.4;
        ctx.fillRect(snap(cx + Math.cos(an) * (2 + t * 5)), snap(cy + Math.sin(an) * (2 + t * 5)), 1, 1);
      }
    }
    if (p.row.glint && mt >= 3 && mt < p.from) {
      const cx = x + limb.tx;
      const cy = y + limb.ty;
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(mt * 1.6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(snap(cx - 3), snap(cy), 6, 1);
      ctx.fillRect(snap(cx), snap(cy - 3), 1, 6);
    }
    ctx.restore();
  }

  /** Draw fighter `f` of `world`; `alpha` and `time` are the loop's step fraction and the seconds since the page started. */
  function fighter(ctx, f, alpha, time, world) {
    if (f.state === 'dead') return;
    const sprite = KB.SPRITES[f.char.id];
    const a = animOf(f);
    const hitlag = f.state === 'hitstun' && f.flash > 0;
    let x = Kit.feel.drawX(f, alpha) + (hitlag ? (f.flash % 2 ? -1 : 1) : 0);
    const y = Kit.feel.drawY(f, alpha);
    const whiteMode = f.flash > 0 && f.flash % 4 !== 0;
    const blink = (f.invuln > 0 && f.respawning === false && f.invuln % 6 < 3 && f.state !== 'ledge') || (f.respawning && f.invuln % 10 < 3);
    const color = Kit.playerColor(f.index + 1);

    const floor = floorUnder(world, f);
    if (floor !== null && floor - f.y < 90) {
      const w = Math.max(3, 11 - (floor - f.y) / 9);
      ctx.fillStyle = 'rgb(0 0 0 / 35%)';
      ctx.fillRect(snap(x - w / 2), floor, w, 1);
    }

    const img = frame(sprite, f.char.id, f.alt ? 1 : 0, whiteMode ? 1 : 0, a.kind);
    const ghostImg = frame(sprite, f.char.id, f.alt ? 1 : 0, 0, a.kind);
    a.trail.forEach((g, i) => {
      if (i === 0) return;
      ctx.save();
      ctx.globalAlpha = 0.32 - i * 0.055;
      ctx.translate(snap(g.x), snap(g.y));
      ctx.transform(1, 0, -g.lean / SPRITE_H, 1, 0, 0);
      ctx.scale(g.turn * g.sx, g.sy);
      ctx.drawImage(ghostImg, -SPRITE_W / 2, -SPRITE_H);
      ctx.restore();
    });
    ctx.save();
    if (f.dodgeInv) ctx.globalAlpha = 0.45;
    else if (blink) ctx.globalAlpha = 0.55;
    const bob = a.run > 0 ? -Math.abs(Math.sin(a.run * Math.PI)) * 1.2 : 0;
    ctx.translate(snap(x + a.lean * 0.2 + a.dx), snap(y + bob + a.dy));
    if (a.rot) { ctx.translate(0, -9); ctx.rotate(a.rot); ctx.translate(0, 9); }
    ctx.transform(1, 0, -a.lean / SPRITE_H, 1, 0, 0);
    ctx.scale(a.turn * a.sx, a.sy);
    ctx.drawImage(img, -SPRITE_W / 2, -SPRITE_H);
    ctx.restore();

    if (f.state === 'shield' || f.shieldstun > 0) {
      const r = 7 + 7 * (f.shield / KB.PHYS.SHIELD_MAX) + (f.shieldstun > 0 ? 1.5 : 0) + Math.sin(time * 14) * 0.4;
      const cy = y - 9;
      ctx.save();
      ctx.globalAlpha = f.shieldstun > 0 ? 0.5 : 0.28;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(snap(x), snap(cy), r, 0, Math.PI * 2);
      ctx.fill();
      drawRing(ctx, x, cy, r, '#ffffff', 0.7);
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(snap(x - r * 0.55), snap(cy - r * 0.6), 2, 1);
      ctx.fillRect(snap(x - r * 0.65), snap(cy - r * 0.45), 1, 2);
      ctx.restore();
    }
    if (a.pose) {
      drawSwooshes(ctx, a, style(f, sprite));
      drawExtras(ctx, f, a, x, y, alpha, time);
      drawLimbs(ctx, f, a, x, y, alpha, style(f, sprite));
    }
    if (f.state === 'shieldbreak') {
      for (let i = 0; i < 3; i++) {
        const t = time * 5 + i * 2.1;
        ctx.fillStyle = '#ffe28a';
        ctx.fillRect(snap(x + Math.cos(t) * 7 - 1), snap(y - SPRITE_H - 2 + Math.sin(t) * 2), 2, 2);
      }
    }
    if (f.state === 'ledge') {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(f.ledge.x - 1), Math.round(f.ledge.y - 1), 2, 2);
    }
    ctx.save();
    ctx.translate(snap(x) - Math.round(x), snap(y) - Math.round(y));
    Kit.text(ctx, `P${f.index + 1}`, Math.round(x), Math.round(y - SPRITE_H - 9), { color, align: 'center', shadow: '#000' });
    ctx.restore();
  }

  function projectile(ctx, p, world, alpha = 0) {
    const x = p.x + (world.freeze > 0 ? 0 : (p.vx || 0) * alpha);
    const y = p.y + (world.freeze > 0 ? 0 : (p.vy || 0) * alpha);
    if (p.kind === 'bolt') {
      ctx.save();
      ctx.translate(snap(x) - Math.round(x), snap(y) - Math.round(y));
      Kit.text(ctx, p.text, Math.round(x), Math.round(y - 3), { color: '#9fd0ff', align: 'center', shadow: '#10204a' });
      ctx.restore();
      ctx.fillStyle = '#9fd0ff';
      ctx.globalAlpha = 0.35;
      for (let i = 1; i <= 3; i++) ctx.fillRect(snap(x - Math.sign(p.vx || 1) * (10 + i * 3)), snap(y), 2, 1);
      ctx.globalAlpha = 1;
    } else if (p.kind === 'mine') {
      ctx.fillStyle = p.armed && Math.floor(p.t / 6) % 2 ? '#ff5a5a' : '#ffd27a';
      ctx.fillRect(snap(x - 3), snap(y - 4), 6, 4);
      ctx.fillStyle = '#0b6b5e';
      ctx.fillRect(snap(x - 3), snap(y - 1), 6, 1);
      if (p.armed) {
        ctx.fillStyle = '#ff5a5a';
        ctx.fillRect(snap(x - 1), snap(y - 6), 2, 2);
      }
    } else if (p.kind === 'blast') {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#ffcf7a';
      ctx.beginPath();
      ctx.arc(snap(x), snap(y), p.r, 0, Math.PI * 2);
      ctx.fill();
      drawRing(ctx, x, y, p.r, '#ffffff', 0.9);
      ctx.restore();
    }
  }

  /** Draw a small marker at the screen edge for each fighter who is off screen. */
  function offscreen(ctx, world, camX = 0, camY = 0) {
    world.fighters.forEach((f) => {
      if (f.state === 'dead') return;
      const sx = f.x + camX;
      const sy = f.y + camY;
      if (sx >= 4 && sx <= W - 4 && sy >= 8 && sy <= H + 18) return;
      const mx = Math.max(6, Math.min(W - 6, sx));
      const my = Math.max(10, Math.min(H - 26, sy - 9));
      ctx.fillStyle = Kit.playerColor(f.index + 1);
      ctx.fillRect(Math.round(mx - 3), Math.round(my - 3), 7, 7);
      ctx.fillStyle = '#000';
      ctx.fillRect(Math.round(mx - 1), Math.round(my - 1), 3, 3);
    });
  }

  /** Draw the damage and stocks of both fighters along the bottom. */
  function hud(ctx, world) {
    world.fighters.forEach((f, i) => {
      const color = Kit.playerColor(i + 1);
      const x = i === 0 ? 14 : W - 14 - 74;
      ctx.fillStyle = 'rgb(6 6 18 / 70%)';
      ctx.fillRect(x - 3, 154, 80, 25);
      Kit.text(ctx, `P${i + 1} ${f.char.name}`, x, 156, { color, shadow: '#000' });
      const heat = Math.min(1, f.percent / 150);
      const percentColor = `rgb(255 ${Math.round(255 - 170 * heat)} ${Math.round(255 - 200 * heat)})`;
      const shake = f.flash > 0 ? Math.round(Math.sin(f.flash * 3)) : 0;
      Kit.text(ctx, `${Math.floor(f.percent)}%`, x + shake, 165, { color: percentColor, scale: 2, shadow: '#000' });
      for (let s = 0; s < 3; s++) {
        const alive = s < f.stocks;
        ctx.fillStyle = alive ? KB.SPRITES[f.char.id].color : '#2a2440';
        ctx.fillRect(x + 56 + s * 6, 166, 5, 6);
        ctx.fillStyle = alive ? '#fff' : '#2a2440';
        ctx.fillRect(x + 57 + s * 6, 167, 1, 2);
        ctx.fillRect(x + 59 + s * 6, 167, 1, 2);
      }
    });
  }

  KB.render = { background, stage, fighter, update, projectile, offscreen, hud };
})();
