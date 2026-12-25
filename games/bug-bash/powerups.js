// powerups.js: the subagents and the power-up capsules of Bug Bash: their rules (no drawing, so Node
// runs them in the tests) and, at the end, their art for game.js.
//
// SUBAGENTS: two small helpers, half-size ghosts (sprites.js ART.SUBAGENTS) in the player's look, fly one on each side
// of the ship and follow it with a short lag. They fire with the ship, smaller shots. A subagent that is
// hit is lost alone. A freed ship turns into the pair; a capsule adds the pair or replaces a lost one.
//
// CAPSULES: a destroyed enemy sometimes drops one (DROP); it falls slowly and the ship that touches it
// (or one of its subagents) takes it. The three shot power-ups (STEERING, SPEC, AUTOPILOT) replace each
// other and last POWER_SECONDS; GUARDRAIL (a shield for one hit) and SUBAGENTS are kept beside them.
// UNDO clears every enemy shot at once. Drops use their own seeded random (game.dropRng), so the rest
// of a run is the same with or without them.
(() => {
  const BB = (globalThis.BugBash = globalThis.BugBash || {});

  const SUB = {
    gap: 13,          // px from the ship's middle to a subagent's middle.
    y: 172,           // A subagent's middle (the ship's is 170).
    follow: 0.16,     // Share of the way to its place that a subagent goes in one step: the lag.
    // The least distance between a subagent's middle and its ship's: half the ship (7) + half a subagent
    // (3.5), rounded up. It is never drawn over its own ship, moving, at a wall or when it docks, so what is
    // seen hit is what is lost. The ship keeps gap + wall of room on a side with a subagent (rules.js
    // shipBounds), so at a wall there is always room.
    clear: 11,
    hitW: 5, hitH: 6, // Its box: about half the ship's.
    wall: 4,          // px a subagent keeps from the field's edge.
  };

  // The kinds. `shot`: one of the shot power-ups, which replace each other. Colors: none is the enemy
  // shots' orange (#ff7a1a) or a color near it, and none is an enemy's own color.
  const KINDS = {
    subagents: { name: 'SUBAGENTS', line: '2 HELPERS FIRE TOO', color: '#4be3a0', weight: 0.15 },
    steering: { name: 'STEERING', line: 'SHOTS CURVE INTO BUGS', color: '#ff5ce0', shot: true, weight: 0.6 },
    spec: { name: 'SPEC', line: 'SHOTS GO THROUGH ALL', color: '#e070ff', shot: true },
    autopilot: { name: 'AUTOPILOT', line: 'HOLD FIRE FOR RAPID FIRE', color: '#7af2ff', shot: true },
    guardrail: { name: 'GUARDRAIL', line: 'SHIELD TAKES ONE HIT', color: '#9be86b', weight: 0.1 },
    undo: { name: 'UNDO', line: 'ALL BUG SHOTS CLEARED', color: '#ff8fd0' },
  };
  // `weight`: how often a kind drops, against 1 for the others. SUBAGENTS and GUARDRAIL each save a ship,
  // and dropped as often as the others they raised the models' mean end stage by about 2 and 3 stages.
  const ORDER = ['subagents', 'steering', 'spec', 'autopilot', 'guardrail', 'undo'];

  const POWER_SECONDS = 8;   // 6 s changed no model by more than 0.08 stages (POWERUPS-NOTES.md), so it stays 8.
  // Drops. A normal stage drops one capsule, at its `first`th kill (stage 1: soon, so a new player meets one
  // there); never in the bonus stage; never two on the screen. One more a stage (at kill 20-32, half the
  // stages) made the game too easy: the mean end stage of the player models rose by 0.5 to 2.3 stages
  // (POWERUPS-NOTES.md); with one a stage it rises by 0.7 at most.
  const DROP = { first: [5, 9], firstStageOne: [3, 6], fall: 24 };
  const CATCH = { w: 9, h: 10 };   // How near a capsule's middle must come to a ship's or a subagent's.
  // A steering shot looks this far ahead, in a cone at most `cone` px to each side (and no wider than
  // `slope` of the distance ahead); it aims at its target with at most `turn` px/s per s of turn and
  // `maxVx` px/s sideways (about 20 degrees off straight up): an enemy 20-25 px beside the line is hit
  // with a bend you can see, one 40 px beside it is not, and no shot turns back or crosses the field.
  const STEER = { reach: 110, cone: 32, slope: 0.6, turn: 900, maxVx: 110 };
  const AUTO = { every: 0.12, perShip: 3 };            // s between two shots while fire is held; shots on screen.
  const SHIELD_GRACE = 0.6;                              // s of safety after the shield takes a hit.

  // ------------------------------------------------------------- subagents

  /** Give `ship` the pair of subagents (or the one it lacks), starting from (x, y). */
  function addSubagents(ship, x, y) {
    // Each starts clear of the ship's sprite (SUB.clear), on its own side, and flies out from there.
    const sx = BB.shownX(ship);
    for (const side of [-1, 1]) {
      if (!ship.subs.some((sub) => sub.side === side)) ship.subs.push({ side, x: side * (x - sx) < SUB.clear ? sx + side * SUB.clear : x, y });
    }
    ship.subs.sort((a, b) => a.side - b.side);
  }

  /** The place a subagent of `ship` wants to be. */
  function subTarget(ship, sub, shownX, field) {
    return Math.max(field.left + SUB.wall, Math.min(field.right - SUB.wall, shownX + sub.side * SUB.gap));
  }

  /** Move the subagents of each live ship one step toward their places, with a lag and a small bob. */
  function stepSubs(game) {
    for (const ship of game.ships) {
      if (ship.state !== 'alive') { ship.subs = []; continue; }
      const sx = BB.shownX(ship);
      for (const sub of ship.subs) {
        const tx = subTarget(ship, sub, sx, BB.FIELD);
        sub.x += (tx - sub.x) * SUB.follow;
        if (sub.side * (sub.x - sx) < SUB.clear) sub.x = sx + sub.side * SUB.clear;   // The lag stops at the ship's edge.
        const ty = SUB.y + Math.round(Math.sin(game.time * 5 + sub.side) * 1);
        sub.y += (ty - sub.y) * SUB.follow * 2;
      }
    }
  }

  /** The subagent of a live ship whose box takes in (x, y) with a margin, as [ship, sub], or null. */
  function subAt(game, x, y, marginX, marginY) {
    for (const ship of game.ships) {
      if (ship.state !== 'alive') continue;
      for (const sub of ship.subs) {
        if (Math.abs(x - sub.x) <= SUB.hitW / 2 + marginX && Math.abs(y - sub.y) <= SUB.hitH / 2 + marginY) return [ship, sub];
      }
    }
    return null;
  }

  /** A subagent is hit by an enemy of kind `by` (cause 'shot' or 'crash'): it alone is lost. */
  function loseSub(game, ship, sub, by, cause) {
    ship.subs = ship.subs.filter((other) => other !== sub);
    game.events.push({ type: 'subLost', player: ship.index, x: sub.x, y: sub.y, side: sub.side, left: ship.subs.length, by, cause });
  }

  // ------------------------------------------------------------- the ship's shots

  /** How many shots `ship` may have up now. */
  function shotLimit(ship, base) {
    return ship.power && ship.power.kind === 'autopilot' ? AUTO.perShip : base;
  }

  /** The extra shots of a volley from the subagents; each carries the ship's shot power. */
  function volley(ship, sx, y) {
    const shots = [{ x: sx, y, owner: ship.index }];
    for (const sub of ship.subs) shots.push({ x: sub.x, y: sub.y - 4, owner: ship.index, small: true });
    const kind = ship.power && ship.power.kind;
    for (const shot of shots) {
      if (kind === 'steering') { shot.steer = true; shot.vx = 0; }
      if (kind === 'spec') { shot.pierce = true; shot.hitIds = []; }
    }
    return shots;
  }

  /** True when holding fire (`input.hold`) fires now: autopilot, on its own beat. */
  function autoFire(ship, input) {
    if (!(ship.power && ship.power.kind === 'autopilot') || !input.hold) { ship.autoTime = 0; return false; }
    ship.autoTime = (ship.autoTime || 0) + BB.DT;
    if (ship.autoTime < AUTO.every) return false;
    ship.autoTime = 0;
    return true;
  }

  /** Curve a steering shot into the nearest enemy ahead of it, inside a cone: aiming still matters. */
  function steerShot(game, shot) {
    if (!shot.steer) return;
    let best = null;
    for (const enemy of game.enemies) {
      if (enemy.gone) continue;
      const dy = shot.y - enemy.y;
      const dx = enemy.x - shot.x;
      if (dy <= 4 || dy > STEER.reach || Math.abs(dx) > Math.min(STEER.cone, dy * STEER.slope)) continue;   // Only inside a cone ahead.
      if (!best || Math.abs(dx) < Math.abs(best.dx)) best = { dx, dy };
    }
    // Aim to meet the target: the sideways speed that covers dx in the time the shot takes to climb dy.
    const want = best ? Math.max(-STEER.maxVx, Math.min(STEER.maxVx, (best.dx * BB.SHOT.speed) / best.dy)) : shot.vx;
    const turn = STEER.turn * BB.DT;
    shot.vx += Math.max(-turn, Math.min(turn, want - shot.vx));
    shot.x += shot.vx * BB.DT;
  }

  // ------------------------------------------------------------- capsules

  /** Set up the drops of a stage: the kill counts at which it drops a capsule. */
  function startStageDrops(game) {
    const rng = game.dropRng;
    const between = ([lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1));
    game.kills = 0;   // A capsule still falling from the last stage stays: it was earned.
    game.dropAt = [];
    if (game.challenge) return;
    game.dropAt.push(between(game.stage === 1 ? DROP.firstStageOne : DROP.first));
  }

  /** The kind of the next capsule: SUBAGENTS only when a live ship lacks a subagent. */
  function pickKind(game) {
    const rng = game.dropRng;
    const wantsSubs = game.ships.some((ship) => ship.state === 'alive' && ship.subs.length < 2);
    const list = ORDER.filter((kind) => kind !== 'subagents' || wantsSubs);
    const weight = (kind) => KINDS[kind].weight ?? 1;
    let r = rng() * list.reduce((sum, kind) => sum + weight(kind), 0);
    for (const kind of list) { r -= weight(kind); if (r < 0) return kind; }
    return list[list.length - 1];
  }

  /** An enemy was destroyed at (x, y): maybe drop a capsule. */
  function onKill(game, x, y) {
    if (game.challenge || !game.dropAt || game.noDrops) return;
    game.kills += 1;
    // A drop whose kill comes while a capsule is still falling waits for the next kill.
    if (!game.dropAt.length || game.kills < game.dropAt[0] || game.capsule) return;
    game.dropAt.shift();
    // Stage 1's capsule is always SUBAGENTS, so every player meets the helpers in the first minute.
    const kind = game.stage === 1 ? 'subagents' : pickKind(game);
    game.capsule = { x: Math.max(BB.FIELD.left + 6, Math.min(BB.FIELD.right - 6, x)), y, kind };
    game.events.push({ type: 'drop', kind, x: game.capsule.x, y });
  }

  /** Move the capsule down; the first ship (or subagent) it touches takes it. */
  function stepCapsule(game) {
    const capsule = game.capsule;
    if (!capsule) return;
    capsule.y += DROP.fall * BB.DT;
    if (capsule.y > BB.FIELD.height + 8) { game.capsule = null; return; }
    let taker = null;
    let bestDistance = Infinity;
    for (const ship of game.ships) {
      if (ship.state !== 'alive') continue;
      const points = [[BB.shownX(ship), BB.SHIP.y, 5], ...ship.subs.map((sub) => [sub.x, sub.y, 3])];
      for (const [px, py, half] of points) {
        const d = Math.abs(capsule.x - px);
        if (d <= CATCH.w / 2 + half && Math.abs(capsule.y - py) <= CATCH.h && d < bestDistance) { taker = ship; bestDistance = d; }
      }
    }
    if (taker) take(game, taker, capsule.kind), game.capsule = null;
  }

  /** `ship` takes a capsule of `kind`. */
  function take(game, ship, kind) {
    const event = { type: 'pickup', player: ship.index, kind, x: BB.shownX(ship) };
    if (kind === 'subagents') addSubagents(ship, BB.shownX(ship), BB.SHIP.y);
    else if (kind === 'guardrail') ship.shield = true;
    else if (kind === 'undo') {
      event.cleared = game.enemyShots.map((shot) => [shot.x, shot.y]);
      game.enemyShots = [];
    } else {
      event.replaced = ship.power && ship.power.kind !== kind ? ship.power.kind : null;
      ship.power = { kind, time: POWER_SECONDS };
    }
    game.events.push(event);
  }

  /** Count down the shot power-up of each ship; at 0 it ends. */
  function stepPowers(game) {
    for (const ship of game.ships) {
      if (!ship.power) continue;
      ship.power.time -= BB.DT;
      if (ship.power.time <= 0) {
        game.events.push({ type: 'powerEnd', player: ship.index, kind: ship.power.kind });
        ship.power = null;
      }
    }
  }

  /** Before a hit on `ship`: true when its shield takes the hit instead (the shield is then gone). */
  function shieldTakes(game, ship, x, by, cause) {
    if (!ship.shield) return false;
    ship.shield = false;
    ship.safe = Math.max(ship.safe || 0, SHIELD_GRACE);
    game.events.push({ type: 'shieldHit', player: ship.index, x, by, cause });
    return true;
  }

  /** A ship is lost: it loses its subagents, its shot power-up and its shield with it. */
  function onShipLost(ship) {
    ship.subs = [];
    ship.power = null;
    ship.shield = false;
  }

  // ------------------------------------------------------------- art (game.js)


  // The icon in each capsule, 5 x 5 ('x' is lit).
  const ICONS = {
    subagents: ['x...x', 'x...x', '..x..', 'x...x', 'x...x'],   // Two helpers beside a ship.
    steering: ['..xx.', '.x..x', '.x...', '.x.x.', '..xxx'],    // A shot that bends.
    spec: ['..x..', '..x..', 'xxxxx', '..x..', '..x..'],        // A line straight through.
    autopilot: ['x.x.x', 'x.x.x', 'x.x.x', '.....', 'xxxxx'],   // Many shots.
    guardrail: ['xxxxx', 'x...x', 'x...x', '.x.x.', '..x..'],   // A shield.
    undo: ['.xxx.', 'x...x', 'xx..x', 'x...x', '.xxx.'],        // Turn back.
  };

  // ------------------------------------------------------------- drawing (the page only)

  /**
   * The drawing of the subagents, capsules, shields, timers and the captive, for game.js. `ctx` is the
   * screen, `bake(rows, palette)` makes a small canvas, `colors` the players' colors.
   */
  function createLook(ctx, bake, colors) {
    // The half-size ghosts of sprites.js; the outline takes the player's color, as on the ships.
    const mini = BB.ART.SUBAGENTS.map((one, i) => bake(one.rows, { ...one.palette, O: colors[i] }));
    const icons = Object.fromEntries(ORDER.map((kind) => [kind, bake(ICONS[kind], { x: '#05040f' })]));
    const lit = Object.fromEntries(ORDER.map((kind) => [kind, bake(ICONS[kind], { x: KINDS[kind].color })]));

    /** A capsule: a rounded box in its color with its dark icon, and a dark edge so it stands apart. */
    function drawCapsule(kind, x, y, clock) {
      const px = Math.round(x) - 4;
      const py = Math.round(y) - 4;
      ctx.fillStyle = '#05040f';
      ctx.fillRect(px - 1, py, 11, 9);
      ctx.fillRect(px, py - 1, 9, 11);
      ctx.fillStyle = KINDS[kind].color;
      ctx.fillRect(px, py + 1, 9, 7);
      ctx.fillRect(px + 1, py, 7, 9);
      // A slow white glint on its edge: it reads as a thing to take, not a thing that hurts.
      if (Math.floor(clock * 3) % 3 === 0) { ctx.fillStyle = '#ffffff'; ctx.fillRect(px + 1, py + 1, 1, 2); }
      ctx.drawImage(icons[kind], px + 2, py + 2);
    }

    /** The subagents of a ship. */
    function drawSubs(ship, drawX) {
      for (const sub of ship.subs) {
        const image = mini[ship.index];
        ctx.drawImage(image, Math.round(drawX(sub)) - 3, Math.round(sub.y) - 4);
      }
    }

    /** A shield: a ring of dashes around the ship, in GUARDRAIL's green. */
    function drawShield(x, y, clock) {
      ctx.fillStyle = KINDS.guardrail.color;
      for (let i = 0; i < 16; i++) {
        if ((i + Math.floor(clock * 8)) % 4 === 3) continue;
        const a = (i / 16) * Math.PI * 2;
        ctx.fillRect(Math.round(x + Math.cos(a) * 11), Math.round(y + Math.sin(a) * 11), 1, 1);
      }
    }

    /** The time left of a shot power-up: a bar under the ship in its color. It blinks in the last 2 s. */
    function drawTimer(ship, x, clock) {
      if (!ship.power) return;
      const t = ship.power.time;
      if (t < 2 && Math.floor(clock * 6) % 2 === 0) return;
      const w = Math.max(1, Math.round(16 * (t / POWER_SECONDS)));
      ctx.fillStyle = KINDS[ship.power.kind].color;
      ctx.fillRect(Math.round(x) - 8, 179, w, 1);
    }

    /** The power-ups a ship holds, in its side panel: icon, and the time left as a bar. */
    function drawHeld(ship, left, y) {
      const held = [ship.power && ship.power.kind, ship.shield && 'guardrail'].filter(Boolean);
      held.forEach((kind, i) => {
        const x = left + 30 - held.length * 6 + i * 12;
        ctx.drawImage(lit[kind], x, y);
        if (kind === ship.power?.kind && kind !== 'guardrail') {
          ctx.fillStyle = KINDS[kind].color;
          ctx.fillRect(x, y + 6, Math.max(1, Math.round(5 * (ship.power.time / POWER_SECONDS))), 1);
        }
      });
    }

    return { drawCapsule, drawSubs, drawShield, drawTimer, drawHeld, icons: lit };
  }

  BB.POWERUPS = {
    createLook,
    SUB, KINDS, ORDER, POWER_SECONDS, DROP, CATCH, STEER, AUTO, SHIELD_GRACE, ICONS,
    addSubagents, stepSubs, subAt, loseSub, shotLimit, volley, autoFire, steerShot,
    startStageDrops, onKill, stepCapsule, take, stepPowers, shieldTakes, onShipLost,
  };
})();
