// fighter.js: the rules of a Kiro Bros fight, as one world that moves one
// frame at a time. It reads only the players' inputs and writes `events`
// (a hit, a jump, a KO ...), which game.js turns into sound and effects, so a
// test can run a whole fight in Node without a page.
//
// A fighter is always in one `state`: idle, jumpsquat, air, attack, landlag,
// shield, wavedash, roll, spotdodge, airdodge, hitstun, down, shieldbreak, ledge,
// ledgeclimb or dead. Each state has a function in STATES that reads the input
// and sets the speed; the shared move() then moves the body against the stage.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const { PHYS: P, knockback, launchSpeed, hitstunFrames, hitlagFrames, circleHitsRect } = KB;
  const HW = P.WIDTH / 2;
  const HIT_GRAVITY = 0.4;          // Part of its gravity that a launched body feels, so that a kill can go up.
  const TECH_WINDOW = 7;            // Frames that a shield press before landing counts as a tech (and as an L-cancel).
  const WAVE_LAG = 12;              // Frames of a wavedash or wavelanding before the fighter can act.
  const WAVE_FRICTION = 0.04;       // px/frame^2 of ground friction on the speed a wavedash keeps.
  const ATTACK_BUTTONS = ['attack', 'smash', 'special'];
  const INPUT_BUFFER = 6;           // Frames (100 ms) that a fresh press waits for the fighter to be able to act.

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const approach = (v, target, d) => (v < target ? Math.min(target, v + d) : Math.max(target, v - d));

  /** Make a fighter of `char` for player `index`, standing at `spawn`. */
  function createFighter(index, char, spawn, alt = false) {
    return {
      index, char, alt, x: spawn.x, y: spawn.y, vx: 0, vy: 0, face: index === 0 ? 1 : -1, grounded: true, plat: null,
      state: 'idle', t: 0, percent: 0, stocks: 3, shield: P.SHIELD_MAX, jumps: 1, airdodged: false, fastFall: false,
      invuln: 0, dodgeInv: false, hitstun: 0, move: null, moveName: '', mt: 0, hitLog: {}, helpless: false, noGravity: false,
      runT: 0, crouch: false, downT: 0, dropT: 0, ledge: null, noLedge: 0, dead: 0, respawning: false, lag: 0, lcancel: 0,
      shieldstun: 0, prevX: 0, prevY: 0, flash: 0, tether: null, bounced: false, di: null, inp: null, lastHitBy: -1, landSpeed: 0,
      buf: { attack: 0, special: 0, jump: 0, shield: 0, smash: 0 }, wasGrounded: true, dodgeDown: false, hangT: 0, rollDir: 1, canCut: false, climbFrom: null, attackClimb: false, ledgeAttack: false, pendingEvent: null,
    };
  }

  /** Make a world: `chars` are the two characters, `alts` say which fighter wears the alternate colors. */
  function createWorld(stage, chars, alts = [false, false]) {
    const w = {
      stage, frame: 0, freeze: 0, events: [], projectiles: [], plats: [], over: false, winner: -1,
      fighters: chars.map((c, i) => createFighter(i, c, stage.spawns[i], alts[i])),
      ledgeOwner: new Map(),
      tops: stage.solids.map((s) => ({ x0: s.x0, x1: s.x1, y: s.y0 })),
      spawn(p) { w.projectiles.push({ hitDone: new Set(), t: 0, armed: false, ...p }); },
      stick(f) { return f.inp || { x: 0, y: 0 }; },
      detonate(owner) {
        const mine = w.projectiles.find((p) => p.kind === 'mine' && p.owner === owner);
        if (mine) explode(w, mine);
      },
    };
    return w;
  }

  /** Make a neutral input. The input layer fills the same fields. */
  function neutralInput() {
    const held = { attack: false, special: false, jump: false, shield: false, smash: false };
    return { x: 0, y: 0, held, pressed: { ...held } };
  }

  // ------------------------------------------------------------- stage queries

  function platformsOf(w) {
    return w.stage.platforms.concat(w.plats);
  }

  /** Move the body by its speed against the stage; set grounded and the landing speed. */
  function move(f, w) {
    const wasGrounded = f.grounded;
    f.x += f.vx;
    for (const s of w.stage.solids) {
      if (f.x + HW > s.x0 && f.x - HW < s.x1 && f.y > s.y0 + 0.01 && f.y - P.HEIGHT < s.y1) {
        if (f.vx > 0 || f.x < (s.x0 + s.x1) / 2) f.x = s.x0 - HW; else f.x = s.x1 + HW;
        f.vx = 0;
      }
    }
    const prevY = f.y;
    f.y += f.vy;
    f.grounded = false;
    f.landSpeed = 0;
    if (f.vy >= 0) {
      const tops = f.dropT > 0 ? w.tops : w.tops.concat(platformsOf(w));
      for (const p of tops) {
        const over = wasGrounded && f.plat === p ? f.x >= p.x0 && f.x <= p.x1 : f.x + HW > p.x0 && f.x - HW < p.x1;
        if (over && prevY <= p.y + 0.01 && f.y >= p.y) {
          f.landSpeed = f.vy;
          f.y = p.y;
          f.vy = 0;
          f.grounded = true;
          f.plat = p;
          break;
        }
      }
    } else {
      for (const s of w.stage.solids) {
        if (f.x + HW > s.x0 && f.x - HW < s.x1 && prevY - P.HEIGHT >= s.y1 - 0.01 && f.y - P.HEIGHT < s.y1) {
          f.y = s.y1 + P.HEIGHT;
          f.vy = 0;
        }
      }
    }
    if (!f.grounded) f.plat = null;
  }

  function setState(f, state) {
    f.state = state;
    f.t = 0;
  }

  function emit(w, type, f, extra = {}) {
    w.events.push({ type, index: f.index, x: f.x, y: f.y, ...extra });
  }

  // ------------------------------------------------------------- moves

  /** Choose the move for a button and a stick direction; return [name, move] or null. */
  function pickMove(f, inp, w) {
    const { x, y } = inp;
    const moves = f.char.moves;
    const air = !f.grounded;
    const forward = x !== 0 && x === f.face;
    const choose = (slot) => [slot, f.char.choose && f.char.choose(slot, f, w) || moves[slot]];
    if (inp.pressed.special) {
      if (x !== 0 && !air) f.face = x;
      return choose(y < 0 ? 'upspecial' : 'special');
    }
    if (inp.pressed.attack || inp.pressed.smash) {
      const smash = inp.pressed.smash && !air;
      if (air) {
        if (y < 0) return choose('uair');
        if (y > 0) return choose('dair');
        if (forward) return choose('fair');
        if (x !== 0) return choose('bair');
        return choose('nair');
      }
      if (x !== 0) f.face = x;
      if (smash) return choose(y < 0 ? 'usmash' : y > 0 ? 'dsmash' : 'fsmash');
      if (y < 0) return choose('utilt');
      if (y > 0) return choose('dtilt');
      if (x !== 0) return choose(f.runT > P.RUN_FRAMES ? 'dash' : 'ftilt');
      return choose('jab');
    }
    return null;
  }

  function startMove(f, w, name, move) {
    if (move.helpless && f.helpless) return false;
    f.move = move;
    f.moveName = name;
    f.mt = 0;
    f.hitLog = {};
    f.tether = null;
    setState(f, 'attack');
    emit(w, 'swing', f, { pitch: move.swing || 0, sfx: move.sfx || 'swing', name });
    return true;
  }

  /** Return the hitboxes that a move has now: circles in the world. */
  function activeHits(f) {
    const move = f.move;
    if (!move || (f.state !== 'attack' && !f.ledgeAttack)) return [];
    const out = [];
    move.hits.forEach((h, i) => {
      if (f.mt < h.from || f.mt > h.to) return;
      const last = f.hitLog[i];
      if (last !== undefined && !(h.every && f.mt - last >= h.every)) return;
      const r = Array.isArray(h.r) ? h.r[0] + ((h.r[1] - h.r[0]) * (f.mt - h.from)) / Math.max(1, h.to - h.from) : h.r;
      out.push({ ...h, id: i, r, x: f.x + f.face * h.x, y: f.y + h.y, face: f.face, owner: f.index });
    });
    return out;
  }

  // ------------------------------------------------------------- states

  const STATES = {
    idle(f, inp, w, d) {
      const stats = f.char.stats;
      if (!f.grounded) { setState(f, 'air'); return STATES.air(f, inp, w, d); }
      f.jumps = 1;
      f.airdodged = false;
      f.helpless = false;
      f.fastFall = false;
      if (f.respawning && (ATTACK_BUTTONS.concat(['jump', 'shield']).some((b) => inp.pressed[b]) || inp.x !== 0 || inp.y !== 0)) {
        f.respawning = false;
        f.invuln = Math.min(f.invuln, 40);
        const p = w.plats.find((q) => q.owner === f.index);
        if (p) p.life = Math.min(p.life, 24);
      }
      if (inp.held.shield && f.shield > 0) { setState(f, 'shield'); return; }
      if (inp.pressed.jump) { setState(f, 'jumpsquat'); return; }
      const picked = pickMove(f, inp, w);
      if (picked && startMove(f, w, picked[0], picked[1])) {
        if (picked[0] === 'dash') f.vx = f.face * stats.run;
        return;
      }
      f.crouch = inp.y > 0;
      if (f.crouch && f.plat && !w.tops.includes(f.plat) && ++f.downT >= 8) {
        f.dropT = 14;
        f.y += 1;
        f.grounded = false;
        f.downT = 0;
        return;
      }
      if (!f.crouch) f.downT = 0;
      if (inp.x !== 0 && !f.crouch) {
        f.face = inp.x;
        f.runT += 1;
        f.vx = approach(f.vx, inp.x * (f.runT > P.RUN_FRAMES ? stats.run : stats.walk), 0.4);
      } else {
        f.runT = 0;
        f.vx = approach(f.vx, 0, P.GROUND_FRICTION * 2);
      }
    },

    jumpsquat(f, inp, w) {
      f.vx = approach(f.vx, 0, P.GROUND_FRICTION);
      if (f.t >= P.JUMPSQUAT) {
        const full = inp.held.jump;
        f.vy = -f.char.stats.jump * (full ? 1 : P.SHORT_HOP_RATIO);
        f.grounded = false;
        f.plat = null;
        f.canCut = full;
        setState(f, 'air');
        f.pendingEvent = 'jump';
      }
    },

    air(f, inp, w, d) {
      const stats = f.char.stats;
      if (inp.x !== 0) {
        const next = f.vx + inp.x * stats.airAccel;
        if (Math.abs(next) <= stats.air || Math.abs(next) < Math.abs(f.vx)) f.vx = next;
      }
      f.vx = approach(f.vx, 0, P.AIR_FRICTION);
      if (f.canCut && f.t <= P.HOP_WINDOW && !inp.held.jump) {
        f.vy = Math.max(f.vy, -stats.jump * P.SHORT_HOP_RATIO);
        f.canCut = false;
      }
      if (f.t > P.HOP_WINDOW) f.canCut = false;
      if (!f.helpless) {
        if (inp.pressed.jump && f.jumps > 0) {
          f.jumps -= 1;
          f.vy = -stats.djump;
          if (inp.x !== 0) f.face = inp.x;
          f.vx = inp.x !== 0 ? inp.x * stats.air * 0.85 : f.vx * 0.5;
          f.fastFall = false;
          f.canCut = false;
          emit(w, 'djump', f);
          return;
        }
        if (inp.pressed.shield && !f.airdodged) { setState(f, 'airdodge'); return; }
        const picked = pickMove(f, inp, w);
        if (picked && startMove(f, w, picked[0], picked[1])) return;
        if (d.yDownEdge && f.vy >= 0 && !f.fastFall) { f.fastFall = true; f.vy = stats.fastFall; emit(w, 'fastfall', f); }
      }
      if (!f.noGravity) f.vy = Math.min(f.vy + stats.gravity, f.fastFall ? stats.fastFall : stats.fall);
      tryLedge(f, w, inp);
    },

    attack(f, inp, w) {
      const move = f.move;
      const stats = f.char.stats;
      f.mt += 1;
      if (move.on) move.on(f.mt, f, w);
      if (!f.grounded || f.noGravity) {
        if (!f.noGravity) f.vy = Math.min(f.vy + stats.gravity, stats.fall);
        if (inp.x !== 0 && !move.helpless && move.air) f.vx = clamp(f.vx + inp.x * stats.airAccel * 0.5, -stats.air, stats.air);
        tryLedge(f, w, inp);
        if (f.state !== 'attack') return;
      } else {
        f.vx = approach(f.vx, 0, P.GROUND_FRICTION * (move.slide ? 0.5 : 2));
      }
      if (f.mt >= move.len) {
        if (move.helpless && !f.grounded) f.helpless = true;
        setState(f, f.grounded ? 'idle' : 'air');
        f.move = null;
      }
    },

    wavedash(f, inp, w) {
      if (!f.grounded) { setState(f, 'air'); return; }
      f.vx = approach(f.vx, 0, WAVE_FRICTION);
      if (f.t >= 4) {
        if (inp.pressed.jump) { setState(f, 'jumpsquat'); return; }
        if (inp.held.shield && f.shield > 0) { setState(f, 'shield'); return; }
        const picked = pickMove(f, inp, w);
        if (picked && startMove(f, w, picked[0], picked[1])) return;
      }
      if (f.t >= WAVE_LAG) setState(f, 'idle');
    },

    landlag(f) {
      f.vx = approach(f.vx, 0, P.GROUND_FRICTION * 2);
      if (!f.grounded) setState(f, 'air');
      else if (f.t >= f.lag) setState(f, 'idle');
    },

    shield(f, inp, w, d) {
      f.vx = approach(f.vx, 0, P.GROUND_FRICTION * 2);
      f.shield -= P.SHIELD_DRAIN;
      if (f.shieldstun > 0) f.shieldstun -= 1;
      if (f.shield <= 0) {
        f.shield = 0;
        f.vy = -3.2;
        f.grounded = false;
        setState(f, 'shieldbreak');
        emit(w, 'shieldbreak', f);
        return;
      }
      if (!f.grounded) { setState(f, 'air'); return; }
      if (inp.pressed.jump) { setState(f, 'jumpsquat'); return; }
      if (f.shieldstun > 0) return;
      if (d.yDownEdge) { setState(f, 'spotdodge'); emit(w, 'roll', f); return; }
      if (d.xFlick) { f.rollDir = inp.x; setState(f, 'roll'); emit(w, 'roll', f); return; }
      if (!inp.held.shield) { f.lag = 5; setState(f, 'landlag'); }
    },

    roll(f) {
      f.dodgeInv = f.t >= 4 && f.t <= 20;
      f.vx = f.rollDir * f.char.stats.roll * (f.t <= 22 ? 1 : 0.3);
      if (!f.grounded) setState(f, 'air');
      else if (f.t >= 30) { f.vx = 0; setState(f, 'idle'); }
    },

    spotdodge(f) {
      f.dodgeInv = f.t >= 3 && f.t <= 18;
      f.vx = 0;
      if (f.t >= 24) setState(f, 'idle');
    },

    airdodge(f, inp, w) {
      if (f.t === 1) {
        const len = Math.hypot(inp.x, inp.y) || 1;
        f.vx = (inp.x / len) * 3.2 * (inp.x || inp.y ? 1 : 0);
        f.vy = (inp.y / len) * 3.2 * (inp.x || inp.y ? 1 : 0);
        f.airdodged = true;
        f.dodgeDown = inp.y > 0;
        emit(w, 'roll', f);
      }
      f.dodgeInv = f.t >= 3 && f.t <= 20;
      f.vx = approach(f.vx, 0, 0.1);
      f.vy = approach(f.vy, 0, 0.1);
      if (f.grounded) { if (f.dodgeDown) wavedash(f, w); else land(f, w, 8); return; }
      if (f.t >= 26) { setState(f, 'air'); f.vy = Math.max(f.vy, 0.2) * 0.5; }
    },

    hitstun(f, inp, w) {
      const stats = f.char.stats;
      if (f.di) applyDI(f, inp);
      f.hitstun -= 1;
      f.vx = approach(f.vx, 0, P.LAUNCH_DECAY * (f.grounded ? 3 : 1));
      if (!f.grounded) f.vy = Math.min(f.vy + stats.gravity * HIT_GRAVITY, stats.fall * 1.4);
      if (f.grounded) {
        if (f.landSpeed > P.TUMBLE_SPEED && f.hitstun > 0 && !f.bounced) {
          if (f.lcancel > 0) { f.invuln = 14; f.hitstun = 0; f.vx = 0; setState(f, 'idle'); emit(w, 'tech', f); return; }
          f.vy = -f.landSpeed * 0.5;
          f.grounded = false;
          f.bounced = true;
          setState(f, 'down');
          f.downT = 0;
          emit(w, 'bounce', f);
          return;
        }
        if (f.hitstun <= 0) setState(f, 'idle');
      } else if (f.hitstun <= 0) {
        setState(f, 'air');
      }
    },

    down(f, inp, w) {
      f.vx = approach(f.vx, 0, P.GROUND_FRICTION);
      if (!f.grounded) {
        f.vy = Math.min(f.vy + f.char.stats.gravity, f.char.stats.fall);
        return;
      }
      if (f.t >= 22) { f.invuln = 12; setState(f, 'idle'); }
    },

    shieldbreak(f, inp, w) {
      const stats = f.char.stats;
      f.vx = approach(f.vx, 0, P.GROUND_FRICTION);
      if (!f.grounded) f.vy = Math.min(f.vy + stats.gravity, stats.fall);
      else if (f.t > P.SHIELD_BREAK_STUN) { f.shield = P.SHIELD_MAX * 0.5; setState(f, 'idle'); }
    },

    ledge(f, inp, w, d) {
      f.vx = 0;
      f.vy = 0;
      f.noGravity = true;
      const l = f.ledge;
      f.hangT += 1;
      if (inp.pressed.jump || inp.y < 0 || inp.pressed.attack || inp.pressed.special || inp.pressed.smash) {
        f.attackClimb = inp.pressed.attack || inp.pressed.special || inp.pressed.smash;
        f.climbFrom = { x: f.x, y: f.y };
        setState(f, 'ledgeclimb');
        return;
      }
      if (inp.y > 0 || (inp.x !== 0 && inp.x !== f.face) || inp.pressed.shield || f.hangT > P.LEDGE_HANG_MAX) {
        w.ledgeOwner.delete(l);
        f.ledge = null;
        f.noLedge = P.LEDGE_COOLDOWN;
        f.vx = -f.face * 0.6;
        setState(f, 'air');
        f.fastFall = false;
      }
    },

    ledgeclimb(f, inp, w) {
      const l = f.ledge;
      const total = 26;
      f.invuln = Math.max(f.invuln, 2);
      const k = clamp(f.t / total, 0, 1);
      const to = { x: l.x - l.side * 9, y: l.y };
      f.x = f.climbFrom.x + (to.x - f.climbFrom.x) * k;
      f.y = f.climbFrom.y + (to.y - f.climbFrom.y) * (k < 0.5 ? k * 1.6 : 0.8 + (k - 0.5) * 0.4);
      f.vx = 0;
      f.vy = 0;
      f.noGravity = true;
      if (f.t === 1 && f.attackClimb) {
        f.move = f.char.moves.ledgeattack;
        f.moveName = 'ledgeattack';
        f.hitLog = {};
        f.ledgeAttack = true;
        emit(w, 'swing', f, { pitch: f.move.swing, sfx: 'swing', name: 'ledgeattack' });
      }
      if (f.ledgeAttack) f.mt = f.t;
      if (f.t >= total) {
        f.y = l.y;
        f.x = to.x;
        w.ledgeOwner.delete(l);
        f.ledge = null;
        f.grounded = true;
        f.noGravity = false;
        f.ledgeAttack = false;
        f.move = null;
        f.invuln = 8;
        setState(f, 'idle');
      }
    },
  };

  /** Land from the air: reset jumps, then lag for `lag` frames (halved by an L-cancel). */
  function land(f, w, lag) {
    f.jumps = 1;
    f.airdodged = false;
    f.helpless = false;
    f.fastFall = false;
    f.move = null;
    const cancelled = f.lcancel > 0 && lag > 0;
    f.lag = cancelled ? Math.ceil(lag / 2) : lag;
    if (f.landSpeed > 1) emit(w, 'land', f, { speed: f.landSpeed });
    if (f.lag > 0) setState(f, 'landlag'); else setState(f, 'idle');
  }

  /** Land out of a downward air dodge: keep the dodge's sideways speed and slide on the ground. */
  function wavedash(f, w) {
    f.jumps = 1;
    f.airdodged = false;
    f.helpless = false;
    f.fastFall = false;
    f.move = null;
    f.dodgeInv = false;
    if (Math.abs(f.vx) > 0.3) f.face = Math.sign(f.vx);
    emit(w, 'wavedash', f, { dir: Math.sign(f.vx) || f.face, speed: Math.abs(f.vx) });
    setState(f, 'wavedash');
  }

  function tryLedge(f, w, inp) {
    if (f.grounded || (f.vy < 0 && !f.tether) || f.noLedge > 0 || f.state === 'hitstun') return;
    for (const l of w.stage.ledges) {
      if (w.ledgeOwner.has(l)) continue;
      const outside = (f.x - l.x) * l.side >= -4;
      if (outside && Math.abs(f.x - l.x) <= P.LEDGE_REACH_X + HW && f.y >= l.y - P.LEDGE_REACH_UP && f.y <= l.y + P.LEDGE_REACH_DOWN) {
        if (inp.y > 0 && f.state !== 'attack') continue;
        w.ledgeOwner.set(l, f.index);
        f.ledge = l;
        f.hangT = 0;
        f.x = l.x + l.side * 5;
        f.y = l.y + 14;
        f.vx = 0;
        f.vy = 0;
        f.face = -l.side;
        f.jumps = 1;
        f.airdodged = false;
        f.helpless = false;
        f.fastFall = false;
        f.move = null;
        f.tether = null;
        f.invuln = 50;
        setState(f, 'ledge');
        emit(w, 'ledge', f);
        return;
      }
    }
  }

  function applyDI(f, inp) {
    const { ux, uy, speed } = f.di;
    const len = Math.max(1, Math.hypot(inp.x, inp.y));
    const c = (ux * inp.y - uy * inp.x) / len;
    const a = c * P.DI_MAX;
    f.vx = (ux * Math.cos(a) - uy * Math.sin(a)) * speed;
    f.vy = (ux * Math.sin(a) + uy * Math.cos(a)) * speed;
    f.di = null;
  }

  // ------------------------------------------------------------- hits

  /** Return true when the circle hits fighter `v`'s body. */
  function touches(hb, v) {
    return circleHitsRect(hb.x, hb.y, hb.r, v.x - HW, v.y - P.HEIGHT, v.x + HW, v.y);
  }

  function shieldCircle(v) {
    return { x: v.x, y: v.y - 9, r: 7 + 7 * (v.shield / P.SHIELD_MAX) };
  }

  /** Apply the hit `hb` to fighter `v`. Return true when it landed or was blocked. */
  function hitFighter(w, hb, v) {
    if (hb.dmg <= 0) return false;
    if (v.invuln > 0 || v.dodgeInv || v.state === 'dead' || v.state === 'ledgeclimb') return false;
    const attacker = w.fighters[hb.owner];
    const hitlag = hitlagFrames(hb.dmg);
    const sh = shieldCircle(v);
    const shielded = v.state === 'shield' && (touches(hb, v) || (hb.x - sh.x) ** 2 + (hb.y - sh.y) ** 2 <= (sh.r + hb.r) ** 2);
    if (!shielded && !touches(hb, v)) return false;
    const dir = hb.radial ? (v.x >= hb.x ? 1 : -1) : hb.face;
    if (shielded) {
      v.shield -= hb.dmg * P.SHIELD_HIT_RATIO;
      v.shieldstun = Math.floor(hb.dmg * 0.45 + 2);
      v.vx = dir * (0.8 + hb.dmg * 0.06);
      if (attacker && attacker.grounded) attacker.vx = -dir * 0.6;
      w.freeze = Math.max(w.freeze, hitlag);
      emit(w, 'block', v, { dmg: hb.dmg });
      return true;
    }
    v.percent = Math.min(999, v.percent + hb.dmg);
    let kb = knockback(v.percent, hb.dmg, v.char.stats.weight, hb.kbg, hb.bkb);
    const rad = (hb.ang === 361 ? (v.grounded ? 0 : 45) : hb.ang) * (Math.PI / 180);
    let ux = Math.cos(rad) * dir;
    let uy = -Math.sin(rad);
    if (v.grounded && uy > 0) uy = -uy * 0.5;
    if (v.grounded && kb < 28) uy = 0;
    const norm = Math.hypot(ux, uy) || 1;
    ux /= norm;
    uy /= norm;
    const speed = launchSpeed(kb);
    if (v.ledge) { w.ledgeOwner.delete(v.ledge); v.ledge = null; }
    v.vx = ux * speed;
    v.vy = uy * speed;
    v.di = { ux, uy, speed };
    if (uy < 0 || !v.grounded) v.grounded = false;
    v.hitstun = Math.max(1, hitstunFrames(kb));
    v.move = null;
    v.helpless = false;
    v.bounced = false;
    v.fastFall = false;
    v.lastHitBy = hb.owner;
    v.flash = hitlag + 4;
    v.face = -dir || v.face;
    v.respawning = false;
    setState(v, 'hitstun');
    w.freeze = Math.max(w.freeze, hitlag);
    emit(w, 'hit', v, { dmg: hb.dmg, kb, ux, uy, percent: v.percent });
    return true;
  }

  function explode(w, mine) {
    w.projectiles = w.projectiles.filter((p) => p !== mine);
    w.spawn({ kind: 'blast', owner: mine.owner, x: mine.x, y: mine.y - 4, vx: 0, vy: 0, r: 22, life: 6, dmg: 11, ang: 62, bkb: 28, kbg: 95, radial: true, face: 1 });
    w.events.push({ type: 'boom', index: mine.owner, x: mine.x, y: mine.y });
  }

  function updateProjectiles(w) {
    for (const p of [...w.projectiles]) {
      p.t += 1;
      p.life -= 1;
      if (p.kind === 'bolt') p.x += p.vx;
      if (p.kind === 'mine') {
        p.vy = Math.min(p.vy + 0.12, 2.5);
        p.vx = approach(p.vx, 0, 0.03);
        p.x += p.vx;
        const prev = p.y;
        p.y += p.vy;
        for (const t of w.tops.concat(platformsOf(w))) if (p.x >= t.x0 && p.x <= t.x1 && prev <= t.y + 0.01 && p.y >= t.y) { p.y = t.y; p.vy = 0; }
        if (p.t >= p.arm) p.armed = true;
      }
      const hb = { ...p, face: p.face };
      for (const v of w.fighters) {
        if (v.index === p.owner || p.hitDone.has(v.index)) continue;
        if (p.kind === 'mine') {
          if (p.armed && v.state !== 'dead' && touches({ ...hb, r: 14 }, v)) explode(w, p);
          continue;
        }
        if (hitFighter(w, hb, v)) {
          p.hitDone.add(v.index);
          if (p.kind === 'bolt') p.life = 0;
        }
      }
      if (p.kind === 'bolt' && w.stage.solids.some((s) => p.x > s.x0 && p.x < s.x1 && p.y > s.y0 && p.y < s.y1)) p.life = 0;
      if (p.life <= 0 || p.x < w.stage.blast.left || p.x > w.stage.blast.right || p.y > w.stage.blast.bottom) {
        if (p.kind === 'mine' && p.life <= 0 && p.t > 5) explode(w, p);
        w.projectiles = w.projectiles.filter((q) => q !== p);
      }
    }
  }

  // ------------------------------------------------------------- KO and respawn

  function checkKO(f, w) {
    const b = w.stage.blast;
    if (f.state === 'dead') return;
    if (f.x < b.left || f.x > b.right || f.y < b.top || f.y > b.bottom) {
      emit(w, 'ko', f, { by: f.lastHitBy, edgeX: clamp(f.x, 0, 320), edgeY: clamp(f.y, 0, 180) });
      f.stocks -= 1;
      f.percent = 0;
      f.dead = P.RESPAWN_DELAY;
      f.move = null;
      if (f.ledge) { w.ledgeOwner.delete(f.ledge); f.ledge = null; }
      f.vx = 0;
      f.vy = 0;
      f.lastHitBy = -1;
      setState(f, 'dead');
    }
  }

  function respawn(f, w) {
    const r = w.stage.respawn;
    f.x = r.x;
    f.y = r.y;
    f.vx = 0;
    f.vy = 0;
    f.face = f.index === 0 ? 1 : -1;
    f.grounded = true;
    f.shield = P.SHIELD_MAX;
    f.shieldstun = 0;
    f.invuln = P.RESPAWN_INVULN;
    f.respawning = true;
    f.helpless = false;
    f.jumps = 1;
    f.airdodged = false;
    f.hitstun = 0;
    w.plats = w.plats.filter((p) => p.owner !== f.index);
    const plat = { x0: r.x - r.width / 2, x1: r.x + r.width / 2, y: r.y, life: P.RESPAWN_PLATFORM_FRAMES, owner: f.index, label: '' };
    w.plats.push(plat);
    f.plat = plat;
    setState(f, 'idle');
    emit(w, 'respawn', f);
  }

  // ------------------------------------------------------------- input buffer

  const clearBuffer = (f, names = Object.keys(f.buf)) => names.forEach((n) => { f.buf[n] = 0; });

  /** Remember this frame's fresh presses. Held buttons never refill the buffer. */
  function bufferPresses(f, input) {
    for (const name of Object.keys(f.buf)) if (input.pressed[name]) f.buf[name] = INPUT_BUFFER;
  }

  /** The input as the states see it: a buffered press counts as pressed until a state uses it or the window ends. */
  function bufferedInput(f, input) {
    const pressed = { ...input.pressed };
    for (const name of Object.keys(f.buf)) if (f.buf[name] > 0) pressed[name] = true;
    return { x: input.x, y: input.y, held: input.held, pressed };
  }

  /** Spend the buffered presses that the state change used, so that they do not fire twice. */
  function consumeBuffer(f, before, jumpsBefore) {
    const changed = f.state !== before;
    if ((changed && f.state === 'jumpsquat') || f.jumps < jumpsBefore) clearBuffer(f, ['jump']);
    if (changed && f.state === 'attack') clearBuffer(f, ATTACK_BUTTONS);
    if (changed && (f.state === 'airdodge' || f.state === 'shield')) clearBuffer(f, ['shield']);
  }

  // ------------------------------------------------------------- the frame

  /** Move the world one frame. `inputs[i]` is player i's input (see neutralInput). */
  function stepWorld(w, inputs) {
    w.events.length = 0;
    w.frame += 1;
    w.fighters.forEach((f, i) => {
      f.inp = inputs[i] || neutralInput();
      if (f.state !== 'dead') bufferPresses(f, f.inp);
    });
    if (w.freeze > 0) {
      w.freeze -= 1;
      w.fighters.forEach((f) => { if (f.flash > 0) f.flash -= 1; });
      return;
    }
    if (w.over) return;
    w.plats.forEach((p) => { p.life -= 1; });
    w.plats = w.plats.filter((p) => p.life > 0);

    for (const f of w.fighters) {
      const raw = f.inp;
      if (f.flash > 0) f.flash -= 1;
      if (f.state === 'dead') {
        clearBuffer(f);
        f.dead -= 1;
        if (f.dead <= 0 && f.stocks > 0) respawn(f, w);
        continue;
      }
      if (f.state === 'hitstun' && f.t === 0) { clearBuffer(f); bufferPresses(f, raw); }
      const inp = bufferedInput(f, raw);
      const d = { xFlick: inp.x !== 0 && f.prevX !== inp.x, yDownEdge: inp.y > 0 && f.prevY <= 0 };
      f.prevX = inp.x;
      f.prevY = inp.y;
      f.t += 1;
      if (f.invuln > 0) f.invuln -= 1;
      if (f.noLedge > 0) f.noLedge -= 1;
      if (f.dropT > 0) f.dropT -= 1;
      f.lcancel = raw.pressed.shield ? TECH_WINDOW : Math.max(0, f.lcancel - 1);
      if (f.state !== 'shield' && f.shield < P.SHIELD_MAX && f.state !== 'shieldbreak') f.shield = Math.min(P.SHIELD_MAX, f.shield + P.SHIELD_REGEN);
      f.dodgeInv = false;
      f.noGravity = false;
      f.pendingEvent = null;
      const before = f.state;
      const jumpsBefore = f.jumps;
      STATES[f.state](f, inp, w, d);
      consumeBuffer(f, before, jumpsBefore);
      for (const name of Object.keys(f.buf)) if (f.buf[name] > 0) f.buf[name] -= 1;
      const fixed = f.state === 'ledge' || f.state === 'ledgeclimb';
      if (!fixed) {
        const stateBefore = f.state;
        move(f, w);
        if (f.grounded && !f.wasGrounded && (stateBefore === 'air' || stateBefore === 'attack') && !f.noGravity) {
          if (f.state === 'air') land(f, w, 0);
          else if (stateBefore === 'attack' && f.move && (f.move.air || f.move.helpless)) { const lag = f.move.landLag || (f.move.helpless ? 18 : 0); land(f, w, lag); }
        }
      }
      if (f.pendingEvent) emit(w, f.pendingEvent, f);
      if (f.grounded && f.state === 'air') land(f, w, 0);
      f.wasGrounded = f.grounded;
      checkKO(f, w);
    }

    for (const f of w.fighters) {
      const target = w.fighters[1 - f.index];
      if (f.state !== 'attack' && !f.ledgeAttack) continue;
      for (const hb of activeHits(f)) {
        if (target.state === 'dead') break;
        if (hitFighter(w, hb, target)) f.hitLog[hb.id] = f.mt;
      }
    }
    updateProjectiles(w);
    w.fighters.forEach((f) => checkKO(f, w));

    const alive = w.fighters.filter((f) => f.stocks > 0);
    if (alive.length < 2) {
      w.over = true;
      w.winner = alive.length === 1 ? alive[0].index : -1;
      w.events.push({ type: 'over', winner: w.winner });
    }
  }

  Object.assign(KB, { createWorld, stepWorld, neutralInput, hitFighter, activeHitsOf: activeHits });
})();
