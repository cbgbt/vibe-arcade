// moves-anim.js: the body animation of every move, as data and one pure
// function. For a fighter in the `attack` state (or climbing with a ledge attack), pose() returns how the body
// is squashed, leaned and moved, and where each limb is: from the shoulder
// (or hip) it winds up, swings to the center of the move's hit circle so
// that the limb is there on the first frame that the hit is active, follows
// through, and goes back. render.js draws the limbs; this file knows no
// canvas, so a test can check that the strike lands on the hitbox.
//
// Coordinates are local to the fighter's feet and already mirrored by `face`.
// Angles in the table are degrees as seen with the fighter facing right:
// 0 is forward, 90 down, -90 up, 180 back.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const D = Math.PI / 180;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (t) => Math.max(0, Math.min(1, t));
  const easeOut = (t) => 1 - (1 - t) ** 2.2;
  const easeIn = (t) => t ** 2.4;
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
  const NEUTRAL = [1, 1, 0, 0, 0];               // sx, sy, lean (px at the head), dx, dy
  const SHOULDER = { arm: { x: 2, y: -11 }, leg: { x: 0, y: -5 } };
  const WEAPON = { spec: 11, conductor: 12 };    // Length of the pencil and the baton beyond the hand.
  const PROP_LEN = { chain: 9, lantern: 9, hookrope: 9, zap: 8, tripwire: 8, gliss: 10, redpen: 11, stick: 7, bow: 11 };  // Props drawn as a line from the hand: the arm stops this far short of the tip.
  const HAND_REACH = 13;                          // The longest arm that has no weapon, before it stretches.

  // wa: the angle of the limb at the end of the windup. w / s: the body at the
  // end of the windup and in the strike. wk: how far out the limb is in the
  // windup (part of the strike distance). over: degrees of follow-through.
  // spin: whole turns of the body. charge: the body trembles in the windup.
  const ANIM = {
    jab: { limb: 'arm', wa: 168, wk: 0.35, over: 0, w: [0.96, 1, -1.5, -1, 0], s: [1.08, 0.98, 3, 2, 0] },
    ftilt: { limb: 'leg', wa: 125, wk: 0.6, over: 25, w: [0.94, 0.95, -2, -1, 0], s: [1.1, 0.96, 3, 2, 0] },
    utilt: { limb: 'arm', wa: 150, wk: 0.55, over: 30, w: [0.95, 0.97, -2, 0, 0], s: [0.94, 1.1, 1, 1, 0] },
    dtilt: { limb: 'leg', wa: 135, wk: 0.55, over: 8, w: [1.06, 0.86, -1, -1, 0], s: [1.18, 0.8, 4, 2, 0] },
    dash: { limb: 'arm', wa: 165, wk: 0.4, over: 0, w: [1, 1, 0, 0, 0], s: [1.22, 0.88, 6, 2, 0] },
    fsmash: { limb: 'arm', wa: -140, wk: 0.65, over: 30, charge: true, glint: true, w: [0.92, 1.05, -3, -2, 0], s: [1.22, 0.9, 5, 3, 0] },
    usmash: { limb: 'arm', wa: 125, wk: 0.55, over: 20, charge: true, glint: true, w: [1.1, 0.82, -1, 0, 0], s: [0.86, 1.22, 1, 1, 0] },
    dsmash: { limb: 'leg', wa: [-60, 30], wk: 0.6, over: 10, charge: true, glint: true, w: [1.08, 0.82, 0, 0, 0], s: [1.2, 0.8, 0, 0, 0] },
    nair: { limb: 'arm', spinLimbs: 2, spin: 1, w: [1, 1, 0, 0, 0], s: [1.05, 0.95, 0, 0, 0] },
    fair: { limb: 'arm', wa: -150, wk: 0.6, over: 25, w: [0.95, 1.04, -2, -1, 0], s: [1.1, 0.95, 4, 1, 0] },
    bair: { limb: 'leg', wa: 40, wk: 0.5, over: 15, w: [1, 0.95, 2, 0, 0], s: [1.08, 0.95, 4, -1, 0] },
    uair: { limb: 'leg', wa: 55, wk: 0.55, over: 30, w: [1, 0.95, -1, 0, 0], s: [0.9, 1.12, 1, 0, 0] },
    ledgeattack: { limb: 'leg', wa: 160, wk: 0.5, over: 40, w: [1.1, 0.82, -2, -1, 1], s: [1.22, 0.8, 4, 2, 0] },
    'spec.ledgeattack': { limb: 'arm', wa: 150, wk: 0.55, over: 35, w: [1.08, 0.84, -2, -1, 1], s: [1.2, 0.82, 4, 2, 0] },
    'conductor.ledgeattack': { limb: 'arm', wa: 150, wk: 0.55, over: 35, w: [1.08, 0.84, -2, -1, 1], s: [1.2, 0.82, 4, 2, 0] },
    dair: { limb: 'leg', wa: 20, wk: 0.5, over: 0, w: [0.9, 0.85, 0, 0, 0], s: [0.85, 1.18, 0, 0, 0] },
    'ghosty.special': { limb: 'arm', wa: 170, wk: 0.4, over: 0, ghost: true, w: [1.2, 0.8, -3, -2, 0], s: [1.55, 0.78, 7, 3, 0] },
    'ghosty.upspecial': { limb: 'arm', wa: 60, wk: 0.5, over: 0, ghost: true, spin: 3, w: [0.85, 1.2, 0, 0, 0], s: [0.8, 1.3, 0, 0, 0] },
    'spec.special': { limb: 'arm', wa: 170, wk: 0.45, over: 0, virt: [{ from: 9, to: 12, x: 12, y: -10 }], w: [0.95, 1.04, -2, -1, 0], s: [1.08, 0.97, 3, 1, 0] },
    'spec.upspecial': { limb: 'arm', wa: 150, wk: 0.5, over: 0, w: [0.95, 1.05, 0, 0, 0], s: [0.9, 1.15, 0, 0, 0] },
    'hook.special': { limb: 'arm', wa: 170, wk: 0.5, over: 0, virt: [{ from: 10, to: 12, x: 14, y: -3 }], w: [1.1, 0.82, -2, -1, 0], s: [1.12, 0.8, 3, 1, 0] },
    'hook.detonate': { limb: 'arm', wa: 60, wk: 0.5, over: 0, virt: [{ from: 3, to: 6, x: 6, y: -19 }], w: [0.97, 1.03, 0, 0, 0], s: [1, 1.04, 1, 0, 0] },
    'hook.upspecial': { limb: 'arm', wa: -120, wk: 0.6, over: 0, w: [0.95, 1.1, 0, 0, 0], s: [0.85, 1.2, 2, 0, 0] },
    'conductor.special': { limb: 'arm', wa: -150, wk: 0.7, over: 15, charge: true, virt: [{ from: 12, to: 16, x: 11, y: -2 }], w: [0.9, 1.12, -2, -1, 0], s: [1.2, 0.82, 3, 2, 0] },
    'conductor.upspecial': { limb: 'arm', wa: 170, wk: 0.5, over: 25, ghost: true, w: [1.05, 0.9, -2, -1, 0], s: [0.85, 1.25, 2, 0, 0] },
  };

  // Per-fighter rows: the base row of the move with the fighter's own limb, prop (see props.js) and word.
  // prop: drawn at the tip. text: a word over the tip while the hit is out. keep: the baton stays in hand.
  // pscale: the size of the prop. tc: the color of the text.
  const OWN = {
    ghosty: {
      jab: { text: 'BOO', tc: '#f2ecff' },
      ftilt: { limb: 'arm', wa: 170, wk: 0.5, over: 15, prop: 'chain' },
      utilt: { prop: 'bang' },
      dtilt: { limb: 'arm', wa: 150, prop: 'chomp' },
      dash: { ghost: true, prop: 'sheet' },
      fsmash: { prop: 'lantern' },
      usmash: { prop: 'ecto' },
      dsmash: { limb: 'arm', prop: 'sheet', pscale: 1.3 },
      nair: { prop: 'orb' },
      fair: { prop: 'ice' },
      bair: { prop: 'tail' },
      uair: { limb: 'arm', wa: 160, prop: 'halo' },
      dair: { limb: 'arm', wa: 20, prop: 'sheetBig' },
      ledgeattack: { limb: 'arm', wa: 150, prop: 'ecto' },
    },
    spec: {
      jab: { prop: 'sticky' },
      ftilt: { limb: 'arm', wa: 170, wk: 0.5, over: 15, prop: 'redpen' },
      utilt: { prop: 'check' },
      dtilt: { limb: 'arm', wa: 150, prop: 'eraser' },
      dash: { prop: 'page', pscale: 1.25 },
      fsmash: { prop: 'stamp', pscale: 1.4, text: 'TODO', tc: '#ff6a5e' },
      usmash: { prop: 'highlighter', pscale: 1.3 },
      dsmash: { limb: 'arm', prop: 'diff', pscale: 1.2 },
      nair: { prop: 'page', pscale: 0.7 },
      fair: { prop: 'stapler' },
      bair: { limb: 'arm', wa: 20, text: '(?)', tc: '#9fd0ff' },
      uair: { limb: 'arm', wa: 160, prop: 'plane' },
      dair: { limb: 'arm', wa: 20, prop: 'weight', pscale: 1.2 },
      ledgeattack: { prop: 'page' },
    },
    hook: {
      jab: { text: 'PING', tc: '#7afff2' },
      ftilt: { limb: 'arm', wa: 170, wk: 0.5, over: 15, prop: 'hookrope' },
      utilt: { prop: 'zap' },
      dtilt: { limb: 'arm', wa: 150, prop: 'tripwire' },
      dash: { ghost: true, prop: 'ff' },
      fsmash: { prop: 'fist', pscale: 1.3, text: 'FORCE!', tc: '#ff6a5e' },
      usmash: { prop: 'reload', pscale: 1.4 },
      dsmash: { limb: 'arm', prop: 'cog', pscale: 1.1 },
      nair: { prop: 'reload', pscale: 0.7 },
      fair: { text: '<<<', tc: '#ffd24a' },
      bair: { text: 'UNDO', tc: '#7afff2' },
      uair: { limb: 'arm', wa: 160, prop: 'rocket' },
      dair: { limb: 'arm', wa: 20, prop: 'table' },
      ledgeattack: { limb: 'arm', wa: 150, text: 'RETRY', tc: '#7afff2' },
    },
    conductor: {
      jab: { keep: true, prop: 'note' },
      ftilt: { limb: 'arm', wa: 170, wk: 0.5, over: 15, prop: 'horn' },
      utilt: { prop: 'cymbal', pscale: 1.3 },
      dtilt: { limb: 'arm', wa: 150, prop: 'fork' },
      dash: { keep: true, ghost: true, text: 'PRESTO', tc: '#ffcf3f' },
      fsmash: { keep: true, text: 'FF', tc: '#ffcf3f' },
      usmash: { prop: 'fermata', pscale: 1.4 },
      dsmash: { limb: 'arm', prop: 'stick' },
      nair: { prop: 'note', pscale: 0.9 },
      fair: { prop: 'bow' },
      bair: { limb: 'arm', wa: 20, prop: 'horn', pscale: 1.5, text: 'TOOT', tc: '#ffcf3f' },
      uair: { limb: 'arm', wa: 160, prop: 'gliss' },
      dair: { limb: 'arm', wa: 20, prop: 'bassdrum', pscale: 1.2 },
      ledgeattack: { keep: true, text: 'ENCORE', tc: '#ffcf3f' },
    },
  };
  Object.entries(OWN).forEach(([id, rows]) => {
    Object.entries(rows).forEach(([name, own]) => {
      ANIM[`${id}.${name}`] = { ...(ANIM[`${id}.${name}`] || ANIM[name]), ...own };
    });
  });

  /** Return the animation row of the fighter's move, or null. */
  function rowOf(f) {
    return ANIM[`${f.char.id}.${f.moveName}`] || ANIM[f.moveName] || null;
  }

  /** Return the start of the strike (the frame before which the limb winds up) for a hit that is active from `from`. */
  function strikeStart(from) {
    return Math.max(0, from - Math.max(2, Math.round(from * 0.45)));
  }

  function mixBody(a, b, t) {
    return a.map((v, i) => lerp(v, b[i], t));
  }

  /** Return the body keyframes at frame `mt`: [sx, sy, lean, dx, dy]. */
  function bodyAt(row, mt, from, to, len) {
    const sA = strikeStart(from);
    if (mt < sA) return mixBody(NEUTRAL, row.w, easeOut(sA ? mt / sA : 1));
    if (mt < from) return mixBody(row.w, row.s, easeIn((mt - sA) / Math.max(1, from - sA)));
    if (mt <= to) return row.s;
    return mixBody(row.s, NEUTRAL, easeInOut(clamp01((mt - to) / Math.max(1, len - to))));
  }

  /** Return the limb for hit `h` (face-normalized x) at frame `mt`: the shoulder, hand and tip, and how far out it is (0 to 1). */
  function limbAt(row, h, wa, mt, len, hasWeapon) {
    const S = SHOULDER[row.limb];
    const dx = h.x - S.x;
    const dy = h.y - S.y;
    const L = Math.hypot(dx, dy) || 1;
    const ang0 = Math.atan2(dy, dx);
    const w = wa * D;
    const sA = strikeStart(h.from);
    let ang;
    let rad;
    let ext = 1;
    if (mt < sA) {
      const t = easeOut(sA ? mt / sA : 1);
      ang = w;
      rad = L * row.wk * lerp(0.15, 1, t);
      ext = clamp01(t * 1.6);
    } else if (mt < h.from) {
      const e = easeIn((mt - sA) / Math.max(1, h.from - sA));
      ang = lerp(w, ang0, e);
      rad = L * lerp(row.wk, 1, e);
    } else if (mt <= h.to) {
      const p = (mt - h.from) / Math.max(1, h.to - h.from);
      ang = ang0 + Math.sign(ang0 - w) * (row.over || 0) * D * p;
      rad = L * (1 + 0.08 * p);
    } else {
      const u = easeInOut(clamp01((mt - h.to) / Math.max(1, len - h.to)));
      ang = ang0 + Math.sign(ang0 - w) * (row.over || 0) * D;
      ang = lerp(ang, 100 * D, u * 0.5);
      rad = L * 1.08 * (1 - u) ** 1.4;
      ext = 1 - u * u;
    }
    const tx = S.x + Math.cos(ang) * rad;
    const ty = S.y + Math.sin(ang) * rad;
    return { ox: S.x, oy: S.y, tx, ty, hx: tx, hy: ty, ext, weapon: hasWeapon };
  }

  /** The spin of nair: two limbs that go around the body. */
  function spinLimbs(row, mt, from, to, len) {
    const sA = strikeStart(from);
    const t = clamp01((mt - sA) / Math.max(1, to - sA));
    const grow = mt < sA ? easeOut(sA ? mt / sA : 1) * 0.3 : mt <= to ? 1 : 1 - easeInOut(clamp01((mt - to) / Math.max(1, len - to)));
    const base = easeInOut(t) * Math.PI * 2 * row.spin;
    return [0, 1].map((i) => {
      const ang = base + i * Math.PI + 0.4;
      const rad = 13 * grow;
      return { ox: 0, oy: -9, tx: Math.cos(ang) * rad, ty: -9 + Math.sin(ang) * rad * 0.8, hx: Math.cos(ang) * rad, hy: -9 + Math.sin(ang) * rad * 0.8, ext: clamp01(grow * 1.5), weapon: false, spin: true };
    });
  }

  /**
   * Return the pose of fighter `f` in the attack state, or null when the move
   * has no row. `body` is { sx, sy, lean, dx, dy, rot }; each limb has
   * ox, oy (where it starts), hx, hy (the hand), tx, ty (the tip: the end of
   * the weapon, or the foot or fist), ext (0 to 1, how much of it shows) and
   * `from` (the frame its hit becomes active).
   */
  function pose(f) {
    const row = (f.state === 'attack' || f.ledgeAttack) && f.move ? rowOf(f) : null;
    if (!row) return null;
    const move = f.move;
    const hits = row.virt ? row.virt : move.hits;
    if (!hits.length) return null;
    const mt = f.mt;
    const hit = (h) => ({ from: h.from, to: h.to, x: h.x, y: h.y });
    const norm = hits.map(hit);
    const from = Math.min(...norm.map((h) => h.from));
    const to = Math.max(...norm.map((h) => h.to));
    const k = bodyAt(row, mt, from, to, move.len);
    let [sx, sy, lean, dx, dy] = k;
    if (row.charge && mt < strikeStart(from)) dx += (mt % 2 ? 0.5 : -0.5) * (mt / Math.max(1, strikeStart(from)));
    let rot = 0;
    if (row.spin) {
      const sA = strikeStart(from);
      rot = easeInOut(clamp01((mt - sA) / Math.max(1, to - sA))) * Math.PI * 2 * row.spin * f.face;
    }
    const weapon = row.limb === 'arm' && WEAPON[f.char.id] > 0 && !row.spinLimbs && (!row.prop || row.keep);
    let limbs;
    if (row.spinLimbs) limbs = spinLimbs(row, mt, from, to, move.len);
    else {
      limbs = norm.map((h, i) => {
        const wa = Array.isArray(row.wa) ? row.wa[i] ?? row.wa[0] : row.wa;
        const l = limbAt(row, h, wa, mt, move.len, weapon);
        const wl = weapon ? WEAPON[f.char.id] : PROP_LEN[row.prop];
        if (wl) {
          const ang = Math.atan2(l.ty - l.oy, l.tx - l.ox);
          const rad = Math.hypot(l.tx - l.ox, l.ty - l.oy);
          const len = Math.min(wl, rad * 0.85);
          l.hx = l.tx - Math.cos(ang) * len;
          l.hy = l.ty - Math.sin(ang) * len;
        }
        l.from = h.from;
        l.to = h.to;
        l.idx = i;
        return l;
      });
    }
    const face = f.face;
    limbs.forEach((l) => {
      ['ox', 'tx', 'hx'].forEach((key) => { l[key] *= face; });
      l.kind = row.limb;
      l.prop = row.prop;
      l.pscale = row.pscale;
      l.hand = Math.hypot(l.hx - l.ox, l.hy - l.oy);
    });
    return { body: { sx, sy, lean: lean * face, dx: dx * face, dy, rot }, limbs, row, from, to, strike: strikeStart(from) };
  }

  KB.anim = { ANIM, pose, rowOf, strikeStart, WEAPON, HAND_REACH };
})();
