// props.js: the things a fighter swings or throws in a move: a sticky note,
// a lantern, a stamp, a cymbal. Each is a small pixel icon or a few dotted
// lines, drawn procedurally at the tip of the limb in game pixels. render.js
// calls draw() for the limb of a move whose animation row names a `prop`.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const snap = (v) => Math.round(v * 3) / 3;

  const PAL = {
    o: '#1a1030', w: '#ffffff', y: '#ffd24a', Y: '#fff27a', r: '#e0463c', R: '#8f2a2a', g: '#4cd964', b: '#4a8cff', c: '#8ff0ff',
    p: '#9d6bff', k: '#3b2a6e', s: '#d9dce6', S: '#7a7f95', t: '#2fd6c4', n: '#8a5a2b', G: '#ffcf3f', m: '#ff8fd0', e: '#ffb04a',
  };

  // One string per row; '.' is empty. The icon is centered on the tip.
  const ICONS = {
    bang: ['..YY..', '.YyyY.', '.Yooy.', '.Yooy.', '.YyyY.', '..YY..', '.YooY.', '..YY..'],
    halo: ['..GGGG..', '.GyyyyG.', 'Gy....yG', 'Gy....yG', '.GyyyyG.', '..GGGG..'],
    ice: ['..c.c..', '.cwcwc.', 'cwccccc', '.cwcwc.', '..ccc..', '...c...'],
    sticky: ['yyyyyyy', 'yoooooy', 'yyyyyyy', 'yoooooy', 'yyyyyyy', 'yooyyyY', 'yyyyYYe'],
    check: ['......gg', '.....ggg', '....ggg.', 'gg.ggg..', 'ggggg...', '.ggg....', '..g.....'],
    plane: ['......w', '....wws', '..wwwSs', 'wwwwSss', '..wwSs.', '....ws.'],
    eraser: ['mmmmmmm', 'mmmmmmm', 'wwwbbbb', 'wwwbbbb', 'wwwbbbb'],
    stamp: ['..RRR..', '..RrR..', '..RrR..', 'RRRrRRR', 'rrrrrrr', 'RRRRRRR'],
    highlighter: ['yyyyyyyy', 'YYYYYYYY', 'sssSSSSS', 'sssSSSSS'],
    plus: ['..ggg..', '..ggg..', 'ggggggg', 'ggggggg', 'ggggggg', '..ggg..', '..ggg..'],
    minus: ['.......', '.......', 'rrrrrrr', 'rrrrrrr', 'rrrrrrr', '.......', '.......'],
    cog: ['..s.s..', '.sSsSs.', 'sSs.sSs', '.s...s.', 'sSs.sSs', '.sSsSs.', '..s.s..'],
    rocket: ['...r...', '..rrr..', '.rwwwr.', '.rwbwr.', '.rwwwr.', 'rrrrrrr', 'r.eYe.r', '..eYe..'],
    table: ['nnnnnnnnn', 'neeeeeeen', '.n.....n.', '.n.....n.', '.n.....n.'],
    note: ['..GGGG.', '..G..G.', '..G....', '..G....', 'GGG....', 'GGG....', '.G.....'],
    cymbal: ['yyyyyyyy', 'Yyyyyyyy', '.yyyyyy.'],
    horn: ['.......GG', 'GGGGGGGyYG', 'G.......GG', '.......GG'],
    fork: ['s.s', 's.s', 's.s', 'sss', '.s.', '.s.', '.S.'],
    fermata: ['..ssss..', '.s....s.', 's..ww..s', '.....w..'],
    bassdrum: ['..rrrrrr..', '.rwwwwwwr.', 'rwwwwwwwwr', 'rwwwwwwwwr', '.rwwwwwwr.', '..rrrrrr..'],
    stapler: ['SSSSSSSS', 'ssssssss', 'SSSSSSSS', 'rrrrr...'],
    weight: ['...SS...', '..SSSS..', '.SSsSSS.', 'SSSsSSSS', 'SSSSSSSS'],
    chomp: ['wwwwwww', 'w.w.w.w', 'rrrrrrr', 'w.w.w.w', 'wwwwwww'],
    fist: ['.tttttt.', 'ttttttttt', 'ttttttttt', 'tttttttt.', '.tttttt..', '..ttt....'],
    lantern: ['..SSS..', '.SyYyS.', '.SYwYS.', '.SyYyS.', '..SSS..'],
    orb: ['.pp.', 'pwpp', 'pppp', '.pp.'],
    orbt: ['.tt.', 'twtt', 'tttt', '.tt.'],
    chevron: ['G...', '.G..', '..G.', '.G..', 'G...'],
  };

  const pixels = (ctx, rows, cx, cy, scale, flip) => {
    const w = rows[0].length;
    const h = rows.length;
    rows.forEach((row, j) => {
      for (let i = 0; i < w; i++) {
        const c = PAL[row[flip < 0 ? w - 1 - i : i]];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(snap(cx + (i - w / 2) * scale), snap(cy + (j - h / 2) * scale), scale, scale);
      }
    });
  };

  const line = (ctx, x0, y0, x1, y1, w, color) => {
    ctx.fillStyle = color;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
    for (let i = 0; i <= n; i++) ctx.fillRect(snap(x0 + ((x1 - x0) * i) / n - w / 2), snap(y0 + ((y1 - y0) * i) / n - w / 2), w, w);
  };

  /** Named props that are not one icon. u: hx, hy, tx, ty, face, mt, from, idx. */
  const DYNAMIC = {
    chain(ctx, u, icon) {
      const n = Math.max(2, Math.round(Math.hypot(u.tx - u.hx, u.ty - u.hy) / 3));
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const sag = Math.sin(t * Math.PI) * 1.2 * (u.mt % 2 ? 1 : -1);
        ctx.fillStyle = i % 2 ? PAL.s : PAL.S;
        ctx.fillRect(snap(u.hx + (u.tx - u.hx) * t - 0.8), snap(u.hy + (u.ty - u.hy) * t + sag - 0.8), 1.6, 1.6);
      }
      if (icon) pixels(ctx, ICONS[icon], u.tx, u.ty + 1, 1, u.face);
      else { ctx.fillStyle = PAL.s; ctx.fillRect(snap(u.tx - 2), snap(u.ty - 2), 4, 4); ctx.fillStyle = PAL.o; ctx.fillRect(snap(u.tx - 1), snap(u.ty - 1), 2, 2); }
    },
    lantern: (ctx, u) => DYNAMIC.chain(ctx, u, 'lantern'),
    tail(ctx, u) {
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const wob = Math.sin(t * 6 + u.mt * 0.8) * 2 * (1 - t * 0.3);
        const x = u.ox + (u.tx - u.ox) * t;
        const y = u.oy + (u.ty - u.oy) * t + wob;
        ctx.fillStyle = i % 2 ? PAL.p : PAL.w;
        const r = 3 - t * 1.6;
        ctx.fillRect(snap(x - r / 2), snap(y - r / 2), r, r);
      }
    },
    sheet(ctx, u, big) {
      const s = big ? 1.5 : 1;
      const x = u.tx;
      const y = u.ty;
      ctx.fillStyle = PAL.w;
      ctx.fillRect(snap(x - 4 * s), snap(y - 3 * s), 8 * s, 5 * s);
      const flap = Math.sin(u.mt * 0.9);
      [[-5, 2], [-2, 3], [1, 2.5], [3.5, 3]].forEach(([dx, dy], i) => {
        ctx.fillRect(snap(x + (dx - 1) * s), snap(y + 1 * s), 2.4 * s, (dy + (i % 2 ? flap : -flap)) * s);
      });
      ctx.fillStyle = PAL.o;
      ctx.fillRect(snap(x - 2.4 * s), snap(y - 1.6 * s), 1.4, 2);
      ctx.fillRect(snap(x + 1 * s), snap(y - 1.6 * s), 1.4, 2);
    },
    sheetBig: (ctx, u) => DYNAMIC.sheet(ctx, u, true),
    ecto(ctx, u) {
      for (let i = 0; i < 7; i++) {
        const t = (u.mt * 0.25 + i / 7) % 1;
        ctx.fillStyle = i % 2 ? PAL.p : PAL.w;
        ctx.globalAlpha = 1 - t;
        ctx.fillRect(snap(u.tx + Math.sin(t * 9 + i) * 3), snap(u.ty + 5 - t * 16), 2, 2);
      }
      ctx.globalAlpha = 1;
    },
    redpen(ctx, u) {
      line(ctx, u.hx, u.hy, u.tx, u.ty, 2.4, PAL.R);
      line(ctx, u.hx, u.hy, u.tx, u.ty, 1.2, PAL.r);
      if (u.mt >= u.from) line(ctx, u.tx - 7, u.ty, u.tx + 7, u.ty, 1.4, PAL.r);
    },
    hookrope(ctx, u) {
      line(ctx, u.hx, u.hy, u.tx, u.ty, 1, PAL.s);
      [[0, 0], [1.4, 1.4], [0.6, 3]].forEach(([a, b]) => {
        ctx.fillStyle = PAL.s;
        ctx.fillRect(snap(u.tx + a * u.face - 1), snap(u.ty + b - 1.5), 2.2, 2.2);
      });
    },
    tripwire(ctx, u) {
      line(ctx, u.hx, u.hy, u.tx, u.ty, 0.8, PAL.s);
      ctx.fillStyle = PAL.S;
      ctx.fillRect(snap(u.tx - 1), snap(u.ty - 3), 2, 6);
      ctx.fillStyle = PAL.Y;
      ctx.fillRect(snap(u.tx - 1), snap(u.ty - 4), 2, 1.5);
    },
    zap(ctx, u) {
      const n = 5;
      let px = u.hx;
      let py = u.hy;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const x = u.hx + (u.tx - u.hx) * t + (i % 2 ? 2.5 : -2.5) * (i < n);
        const y = u.hy + (u.ty - u.hy) * t;
        line(ctx, px, py, x, y, 2, PAL.o);
        line(ctx, px, py, x, y, 1, PAL.Y);
        px = x; py = y;
      }
    },
    gliss(ctx, u) {
      const n = 12;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        ctx.fillStyle = i % 3 ? PAL.G : PAL.w;
        ctx.fillRect(snap(u.hx + (u.tx - u.hx) * t + Math.sin(t * 12 + u.mt) * 2.5 - 0.8), snap(u.hy + (u.ty - u.hy) * t - 0.8), 1.6, 1.6);
      }
    },
    reload(ctx, u) {
      const r = 4.5 * (u.scale || 1);
      for (let i = 0; i < 9; i++) {
        const a = u.mt * 0.5 + i * 0.55;
        ctx.fillStyle = i > 6 ? PAL.w : PAL.t;
        ctx.fillRect(snap(u.tx + Math.cos(a) * r - 0.8), snap(u.ty + Math.sin(a) * r - 0.8), 1.8, 1.8);
      }
    },
    ff(ctx, u) {
      [-3, 1].forEach((dx) => pixels(ctx, ICONS.chevron, u.tx + dx * u.face + 2 * u.face, u.ty, 1.4, u.face));
      for (let i = 0; i < 3; i++) line(ctx, u.tx - u.face * (7 + i * 2), u.ty - 3 + i * 3, u.tx - u.face * (13 + i * 3), u.ty - 3 + i * 3, 1, PAL.w);
    },
    bow(ctx, u) {
      line(ctx, u.hx, u.hy, u.tx, u.ty, 2, PAL.n);
      line(ctx, u.hx, u.hy + 1, u.tx, u.ty + 1, 0.8, PAL.w);
    },
    stick(ctx, u) {
      line(ctx, u.hx, u.hy, u.tx, u.ty, 1.4, PAL.n);
      ctx.fillStyle = PAL.w;
      ctx.fillRect(snap(u.tx - 1.5), snap(u.ty - 1.5), 3, 3);
    },
    diff: (ctx, u) => pixels(ctx, ICONS[u.idx ? 'minus' : 'plus'], u.tx, u.ty, 1.2, u.face),
    page(ctx, u) {
      const w = 8 * (u.scale || 1);
      const h = 10 * (u.scale || 1);
      ctx.fillStyle = PAL.o;
      ctx.fillRect(snap(u.tx - w / 2 - 1), snap(u.ty - h / 2 - 1), w + 2, h + 2);
      ctx.fillStyle = PAL.w;
      ctx.fillRect(snap(u.tx - w / 2), snap(u.ty - h / 2), w, h);
      ctx.fillStyle = PAL.b;
      for (let i = 0; i < 3; i++) ctx.fillRect(snap(u.tx - w / 2 + 1), snap(u.ty - h / 2 + 2 + i * 2.6), w - 2 - (i === 2 ? 3 : 0), 1);
    },
  };

  /** Draw prop `name` at the tip of a limb. u: ox, oy (base), hx, hy (hand), tx, ty (tip), face, mt, from, idx, scale. */
  function draw(ctx, name, u) {
    if (DYNAMIC[name]) { DYNAMIC[name](ctx, u); return; }
    const rows = ICONS[name];
    if (!rows) return;
    pixels(ctx, rows, u.tx, u.ty, u.scale || 1, u.face);
  }

  /** Draw the word of a move (BOO, TODO) over the tip while the hit is out. */
  function word(ctx, text, u, color) {
    if (u.mt < u.from || u.mt > u.to + 8) return;
    const t = u.mt - u.from;
    const y = u.ty - 12 - Math.max(0, t) * 0.4;
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 5) / 6);
    Kit.text(ctx, text, Math.round(u.tx), Math.round(y), { color, align: 'center', shadow: '#000' });
    ctx.globalAlpha = 1;
  }

  KB.props = { draw, word, ICONS, DYNAMIC };
})();
