// characters.js: the four fighters of Kiro Bros: their stats, how hard and
// fast their attacks are, and their two specials each.
//
// A move is data: `len` frames in all, `hits` (circles in front of the fighter
// in px, y up is negative, angle in degrees from the fighter's facing, counted
// up), `landLag` for an aerial, `air` for a move that needs the air, and an
// optional `on(frame, fighter, world)` for what the hits cannot say: speed,
// projectiles, a tether. The normal moves come from one template that each
// fighter scales by damage (`atk`), speed (`spd`, a lower number is faster)
// and reach.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});

  /** Return the normal moves, scaled by `s` ({ atk, spd, reach }). */
  function baseMoves(s) {
    const T = (n) => Math.max(1, Math.round(n * s.spd));
    const R = (n) => Math.round(n * s.reach);
    const hit = (from, to, x, y, r, dmg, ang, bkb, kbg, extra = {}) => ({
      from: T(from), to: Math.max(T(from), T(to)), x: R(x), y, r: Math.round(r * (1 + (s.reach - 1) / 2)),
      dmg: Math.round(dmg * s.atk * 10) / 10, ang, bkb, kbg, ...extra,
    });
    const move = (len, hits, extra = {}) => ({ len: T(len), hits, landLag: 0, ...extra });
    return {
      jab: move(14, [hit(3, 5, 14, -9, 6, 3, 28, 25, 40)], { swing: 4 }),
      ftilt: move(22, [hit(6, 9, 17, -9, 8, 7, 35, 18, 55)], { swing: 2 }),
      utilt: move(19, [hit(5, 8, 4, -22, 9, 6, 85, 18, 60)], { swing: 3 }),
      dtilt: move(16, [hit(5, 7, 15, -3, 7, 5, 72, 18, 40)], { swing: 4 }),
      dash: move(30, [hit(6, 15, 11, -8, 8, 8, 45, 18, 70)], { swing: 1, slide: 1 }),
      fsmash: move(40, [hit(12, 15, 21, -9, 10, 15, 38, 22, 100)], { swing: -5 }),
      usmash: move(37, [hit(10, 15, 0, -25, 11, 14, 88, 22, 95)], { swing: -4 }),
      dsmash: move(38, [hit(8, 13, 17, -4, 8, 12, 40, 18, 90), hit(8, 13, -17, -4, 8, 12, 140, 18, 90)], { swing: -3 }),
      nair: move(22, [hit(4, 11, 0, -9, 11, 5, 45, 10, 25)], { air: true, landLag: 6, swing: 3 }),
      fair: move(26, [hit(8, 11, 16, -9, 9, 9, 38, 20, 70)], { air: true, landLag: 10, swing: 1 }),
      bair: move(24, [hit(6, 9, -17, -9, 9, 11, 142, 20, 80)], { air: true, landLag: 10, swing: 0 }),
      uair: move(22, [hit(6, 9, 0, -24, 10, 8, 88, 20, 70)], { air: true, landLag: 8, swing: 3 }),
      dair: move(28, [hit(8, 13, 0, 3, 9, 9, 285, 15, 60)], { air: true, landLag: 14, swing: -2 }),
      // Not scaled by `spd`: its frames follow the 26-frame climb of fighter.js.
      ledgeattack: { len: 26, landLag: 0, swing: 2, hits: [{ from: 12, to: 15, x: 14, y: -6, r: 10, dmg: 6, ang: 50, bkb: 20, kbg: 60 }] },
    };
  }

  // ------------------------------------------------------------- Ghosty

  const ghosty = (() => {
    const moves = baseMoves({ atk: 0.9, spd: 0.85, reach: 0.9 });
    moves.special = {
      len: 28, landLag: 0, swing: 7, sfx: 'dash',
      hits: [{ from: 6, to: 15, x: 10, y: -9, r: 10, dmg: 8, ang: 38, bkb: 18, kbg: 80 }],
      on(frame, f) {
        if (frame === 6) { f.vx = f.face * 4.4; f.vy = 0; }
        if (frame >= 6 && frame <= 15) { f.vy = 0; f.noGravity = true; }
        if (frame === 16) f.vx *= 0.25;
      },
    };
    moves.upspecial = {
      len: 42, landLag: 0, helpless: true, swing: 9, sfx: 'lift',
      hits: [{ from: 5, to: 22, x: 0, y: -20, r: 11, dmg: 9, ang: 85, bkb: 25, kbg: 85 }],
      on(frame, f, w) {
        if (frame >= 4 && frame <= 22) { f.vy = -2.6; f.vx = w.stick(f).x * 1.5; f.noGravity = true; }
      },
    };
    return {
      id: 'ghosty', name: 'GHOSTY', quote: 'BOO! THAT ONE WAS SPEC APPROVED.', title: 'THE MASCOT',
      blurb: 'FLOATY AND FAST IN THE AIR. LIGHT, SO IT FLIES FAR.',
      special: 'BOO DASH', upSpecial: 'SPIRIT LIFT',
      stats: { weight: 80, walk: 0.75, run: 1.65, jump: 3.1, djump: 3.0, gravity: 0.1, fall: 1.7, fastFall: 2.7, air: 1.3, airAccel: 0.09, roll: 2.6 },
      bars: { weight: 1, speed: 3, air: 4 },
      moves,
    };
  })();

  // ------------------------------------------------------------- Spec

  const spec = (() => {
    const moves = baseMoves({ atk: 0.95, spd: 1, reach: 1.25 });
    moves.special = {
      len: 32, landLag: 0, swing: 5, sfx: 'bolt',
      hits: [],
      on(frame, f, w) {
        if (frame !== 9) return;
        if (w.projectiles.filter((p) => p.owner === f.index && p.kind === 'bolt').length >= 2) return;
        w.spawn({ kind: 'bolt', owner: f.index, x: f.x + f.face * 10, y: f.y - 10, vx: f.face * 3.6, vy: 0, r: 8, life: 80,
          dmg: 7, ang: 28, bkb: 18, kbg: 40, face: f.face, text: ['WHEN', 'SHALL', 'THEN'][Math.floor(Math.random() * 3)] });
      },
    };
    moves.upspecial = {
      len: 46, landLag: 0, helpless: true, swing: 6, sfx: 'pages',
      hits: [
        { from: 6, to: 27, x: 0, y: -14, r: 12, dmg: 1.8, ang: 80, bkb: 3, kbg: 0, every: 5 },
        { from: 28, to: 31, x: 0, y: -16, r: 13, dmg: 6, ang: 85, bkb: 28, kbg: 90 },
      ],
      on(frame, f, w) {
        if (frame >= 4 && frame <= 30) { f.vy = -2.2; f.vx = w.stick(f).x * 1.5; f.noGravity = true; }
      },
    };
    return {
      id: 'spec', name: 'SPEC', quote: 'ALL REQUIREMENTS SHALL BE MET.', title: 'THE SPEC WRITER',
      blurb: 'LONG REACH AND A PLAN. WRITES REQUIREMENTS AT RANGE.',
      special: 'EARS BOLT', upSpecial: 'DESIGN PAGES',
      stats: { weight: 95, walk: 0.7, run: 1.45, jump: 3.2, djump: 3.0, gravity: 0.12, fall: 2.1, fastFall: 3.1, air: 1.15, airAccel: 0.07, roll: 2.4 },
      bars: { weight: 3, speed: 2, air: 3 },
      moves,
    };
  })();

  // ------------------------------------------------------------- Hook

  const hook = (() => {
    const moves = baseMoves({ atk: 0.9, spd: 0.8, reach: 1 });
    moves.special = {
      len: 30, landLag: 0, swing: 8, sfx: 'mine', hits: [],
      on(frame, f, w) {
        if (frame !== 10) return;
        w.projectiles = w.projectiles.filter((p) => !(p.kind === 'mine' && p.owner === f.index));
        w.spawn({ kind: 'mine', owner: f.index, x: f.x + f.face * 14, y: f.y - 3, vx: f.face * 0.6, vy: 0, r: 6, life: 420, arm: 24,
          dmg: 0, ang: 0, bkb: 0, kbg: 0, face: f.face });
      },
    };
    moves.detonate = {
      len: 16, landLag: 0, swing: 10, sfx: 'click', hits: [],
      on(frame, f, w) {
        if (frame === 3) w.detonate(f.index);
      },
    };
    moves.upspecial = {
      len: 38, landLag: 0, helpless: true, swing: 6, sfx: 'rope',
      hits: [{ from: 5, to: 22, x: 8, y: -10, r: 9, dmg: 6, ang: 70, bkb: 20, kbg: 60 }],
      on(frame, f, w) {
        if (frame === 5) {
          const ledge = w.stage.ledges
            .map((l) => ({ l, d: Math.hypot(l.x - f.x, l.y - f.y) }))
            .filter((c) => c.d < 105 && c.l.y < f.y + 24)
            .sort((a, b) => a.d - b.d)[0];
          f.tether = ledge ? ledge.l : null;
        }
        if (frame >= 5 && frame <= 24) {
          f.noGravity = true;
          if (f.tether) {
            const dx = f.tether.x - f.x;
            const dy = f.tether.y - 4 - f.y;
            const d = Math.hypot(dx, dy) || 1;
            f.vx = (dx / d) * 4.2;
            f.vy = (dy / d) * 4.2;
            f.face = dx >= 0 ? 1 : -1;
          } else {
            f.vx = f.face * 1.4 + w.stick(f).x * 0.6;
            f.vy = -2.8;
          }
        }
        if (frame === 25) { f.vx *= 0.3; f.vy *= 0.3; }
      },
    };
    return {
      id: 'hook', name: 'HOOK', quote: 'EVENT WON. HOOK TRIGGERED.', title: 'THE AGENT HOOK',
      blurb: 'QUICK AND TRICKY. SETS TRIGGERS, RECOVERS BY TETHER.',
      special: 'TRIGGER MINE', upSpecial: 'TETHER CLIMB',
      stats: { weight: 88, walk: 0.85, run: 1.9, jump: 3.3, djump: 3.0, gravity: 0.125, fall: 2.3, fastFall: 3.3, air: 1.2, airAccel: 0.08, roll: 2.8 },
      bars: { weight: 2, speed: 4, air: 3 },
      moves,
      choose: (slot, f, w) => (slot === 'special' && w.projectiles.some((p) => p.kind === 'mine' && p.owner === f.index && p.armed) ? moves.detonate : null),
    };
  })();

  // ------------------------------------------------------------- Conductor

  const conductor = (() => {
    const moves = baseMoves({ atk: 1.25, spd: 1.2, reach: 1.1 });
    moves.special = {
      len: 40, landLag: 0, swing: -4, sfx: 'pulse',
      hits: [{ from: 12, to: 22, x: 0, y: -10, r: [8, 28], dmg: 9, ang: 62, bkb: 24, kbg: 90, radial: true }],
    };
    moves.upspecial = {
      len: 48, landLag: 0, helpless: true, swing: 8, sfx: 'swell',
      hits: [{ from: 8, to: 26, x: 6, y: -24, r: 14, dmg: 11, ang: 80, bkb: 30, kbg: 105 }],
      on(frame, f, w) {
        if (frame >= 6 && frame <= 24) { f.vy = -2.5; f.vx = f.face * 0.8 + w.stick(f).x * 1.0; f.noGravity = true; }
      },
    };
    return {
      id: 'conductor', name: 'CONDUCTOR', quote: 'THE WHOLE CREW STAYED IN TIME.', title: 'THE CREW LEAD',
      blurb: 'SLOW AND HEAVY. EVERY HIT KEEPS THE WHOLE CREW IN TIME.',
      special: 'DOWNBEAT', upSpecial: 'CRESCENDO',
      stats: { weight: 118, walk: 0.6, run: 1.2, jump: 3.0, djump: 2.7, gravity: 0.13, fall: 2.3, fastFall: 3.2, air: 0.95, airAccel: 0.06, roll: 2.1 },
      bars: { weight: 5, speed: 1, air: 2 },
      moves,
    };
  })();

  // The name of each move, for the character select and the notes.
  const NAMES = {
    ghosty: { jab: 'BOO!', ftilt: 'CHAIN RATTLE', utilt: 'JUMP SCARE', dtilt: 'ANKLE BITER', dash: 'HAUNTED SLIDE', fsmash: 'LANTERN SWING', usmash: 'ECTO GEYSER', dsmash: 'POLTERGEIST SPIN', nair: 'ORBIT WISPS', fair: 'COLD SHOULDER', bair: 'TAIL WHIP', uair: 'ANGEL MODE', dair: 'BEDSHEET DROP', ledgeattack: 'RISE AND HAUNT', special: 'BOO DASH', upspecial: 'SPIRIT LIFT' },
    spec: { jab: 'STICKY NOTE', ftilt: 'RED PEN', utilt: 'CHECKMARK', dtilt: 'ERASER SWEEP', dash: 'PAGE TURN', fsmash: 'TODO STAMP', usmash: 'HIGHLIGHTER', dsmash: 'DIFF', nair: 'PAGE FLURRY', fair: 'STAPLER', bair: 'CITATION NEEDED', uair: 'PAPER PLANE', dair: 'PAPERWEIGHT', ledgeattack: 'FINAL DRAFT', special: 'EARS BOLT', upspecial: 'DESIGN PAGES' },
    hook: { jab: 'PING', ftilt: 'WEBHOOK WHIP', utilt: 'FIRE EVENT', dtilt: 'TRIPWIRE', dash: 'FAST FORWARD', fsmash: 'FORCE PUSH', usmash: 'HOT RELOAD', dsmash: 'GEAR GRINDER', nair: 'EVENT LOOP', fair: 'MERGE CONFLICT', bair: 'UNDO', uair: 'DEPLOY ROCKET', dair: 'TABLE FLIP', ledgeattack: 'RETRY', special: 'TRIGGER MINE', detonate: 'FIRE TRIGGER', upspecial: 'TETHER CLIMB' },
    conductor: { jab: 'CUE', ftilt: 'BRASS SECTION', utilt: 'CYMBAL CRASH', dtilt: 'TUNING FORK', dash: 'PRESTO', fsmash: 'FORTISSIMO', usmash: 'FERMATA', dsmash: 'DRUM ROLL', nair: 'MAESTRO SPIN', fair: 'BOW STROKE', bair: 'TUBA TOOT', uair: 'GLISSANDO', dair: 'BASS DROP', ledgeattack: 'ENCORE', special: 'DOWNBEAT', upspecial: 'CRESCENDO' },
  };

  KB.ROSTER = [ghosty, spec, hook, conductor];
  KB.ROSTER.forEach((c) => { c.moveNames = NAMES[c.id]; });
})();
