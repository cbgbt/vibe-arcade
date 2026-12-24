// rules.js: the rules of Bug Bash, with no drawing and no sound.
//
// The rules are those of the classic fixed shooter that the game follows: a
// ship that moves left and right along the bottom and fires up, at most two
// shots of a ship on the screen; three ranks of enemies that fly in on
// looping paths, settle in a formation and then dive and shoot; a top rank
// that takes two hits and can catch a ship in a beam; a freed ship that
// comes back as a pair of small subagents beside its owner (powerups.js);
// power-up capsules (powerups.js); a bonus stage (stage 3, then each 4th) in
// which the enemies fly through and do not shoot.
//
// Two players play at the same time, each with their own ships and score.
//
// The world moves in fixed steps of 1/60 s. `step(game, inputs)` does one
// step and returns the events of that step for game.js to draw and play.
// All chance comes from `game.rng`, a function that the caller gives, so the
// same seed gives the same game. Node loads this file in the tests.
(() => {
  const BB = (globalThis.BugBash = globalThis.BugBash || {});

  const DT = 1 / 60;
  const PU = () => BB.POWERUPS;   // powerups.js: the subagents and the capsules.
  // The play field: a centered column of the 320 x 180 screen. The original
  // is portrait; this field keeps its width to ship size ratio (a ship is 14
  // of 200 px) and the side panels hold the scores.
  const FIELD = { left: 60, right: 260, width: 200, center: 160, height: 180 };
  const SHIP = { y: 170, width: 14, height: 16, speed: 96, hitW: 10, hitH: 12 };
  const SHOT = { speed: 300, perShip: 2, buffer: 6 };   // buffer: steps that an early press waits.
  const ENEMY_SHOT = { speed: 120, maxVx: 40 };
  // The formation: 10 columns, 5 rows. Row 0 the top rank (4), rows 1-2 the
  // middle rank (16), rows 3-4 the small bugs (20): 40 enemies.
  const FORMATION = { columns: 10, spacingX: 16, rowY: [24, 36, 48, 60, 72], sway: 10, swayPeriod: 4, breathe: 0.12, breathePeriod: 3 };
  const KINDS = {
    bug: { hp: 1, score: 50, diveScore: 100, w: 9, h: 8 },
    moth: { hp: 1, score: 80, diveScore: 160, w: 11, h: 8 },
    boss: { hp: 2, score: 150, diveScore: 400, w: 13, h: 10 },
  };
  const BOSS_ESCORT_SCORES = [400, 800, 1600];   // A diving boss after 0, 1 or 2 of its escorts are shot.
  const EXTRA_LIVES = { first: 20000, second: 70000, every: 70000 };
  const START_RESERVE = 2;      // Ships in reserve: three ships in all.
  const BEAM = { y: 96, grow: 0.6, hold: 2.2, shrink: 0.5, halfWidth: 14, pull: 40 };
  const CAPTIVE_OFFSET = 12;    // The captured ship sits this far above its captor.
  const CAPTIVE_TRAIL = 40;     // px/s: how fast a captive follows its captor sideways in a dive.
  const RESPAWN = { wait: 2, max: 6 };
  const BOSS_PICK = 0.3;        // The chance that a dive is a dive of the top rank, while one is in the formation.
  const PHASE_SECONDS = { intro: 2.2, clear: 1.2, results: 4, out: 1.5 };
  const CHALLENGE = { perHit: 100, perfect: 10000, enemies: 40 };

  // ------------------------------------------------------------- chance

  /** Return a function that gives numbers from 0 up to 1 from `seed`, always the same ones (mulberry32). */
  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const pick = (rng, list) => list[Math.floor(rng() * list.length)];

  /** True on stage 3, 7, 11 ...: the bonus stage. */
  function isChallenge(stage) {
    return stage >= 3 && (stage - 3) % 4 === 0;
  }

  // ------------------------------------------------------------- paths

  /**
   * Return the points of a smooth path that starts at (x, y) going in
   * `heading` degrees (0 right, 90 down) and follows `segments`: each is
   * [length in px, turn in degrees over that length]. Points are 2 px apart.
   */
  function turtle(x, y, heading, segments) {
    const points = [[x, y]];
    let h = (heading * Math.PI) / 180;
    for (const [length, turn] of segments) {
      const steps = Math.max(1, Math.round(length / 2));
      const dh = ((turn * Math.PI) / 180) / steps;
      const d = length / steps;
      for (let i = 0; i < steps; i++) {
        h += dh;
        x += Math.cos(h) * d;
        y += Math.sin(h) * d;
        points.push([x, y]);
      }
    }
    return points;
  }

  /** Return the mirror of a path about the center of the field. */
  function mirror(points) {
    return points.map(([x, y]) => [FIELD.center * 2 - x, y]);
  }

  // Entry paths: down from the top with a loop out to one side, or in from
  // a lower side with a loop up. Each ends where the enemy turns to its slot.
  const ENTRY = {
    topLeft: turtle(150, -10, 90, [[24, 0], [50, 50], [150, 290]]),
    sideLeft: turtle(54, 156, -25, [[50, 0], [160, -320]]),
  };
  ENTRY.topRight = mirror(ENTRY.topLeft);
  ENTRY.sideRight = mirror(ENTRY.sideLeft);

  // Bonus stage paths: each flies through the field and out.
  const CHALLENGE_PATHS = (() => {
    const swoop = turtle(140, -10, 90, [[40, 0], [70, 80], [120, -260], [60, 40], [200, 0]]);
    const side = turtle(50, 110, -40, [[80, 40], [140, 300], [90, -90], [200, 0]]);
    const figure = turtle(130, -10, 80, [[60, 0], [120, 240], [120, -240], [200, 0]]);
    return { swoopL: swoop, swoopR: mirror(swoop), sideL: side, sideR: mirror(side), figL: figure, figR: mirror(figure) };
  })();

  // The waves of a stage: [path, spawn spacing in s, members as [kind, row, column]].
  // Entry patterns, one per sprint in turn from stage 4: 'mirror' swaps left
  // and right; 'split' sends each one-path wave in from both sides at once,
  // half on each, so two streams cross the field.
  const ENTRY_VARIANTS = [
    { mirror: false, split: false }, { mirror: true, split: false },
    { mirror: false, split: true }, { mirror: true, split: true },
  ];

  /** The entry pattern of a sprint: stage 1 the plain one, stage 2 its mirror, then all four in turn. */
  function entryVariant(stage) {
    if (stage < 4) return ENTRY_VARIANTS[stage === 2 ? 1 : 0];
    const sprint = stage - Math.floor(stage / 4);   // Counts sprints only.
    return ENTRY_VARIANTS[sprint % ENTRY_VARIANTS.length];
  }

  function formationWaves(stage) {
    const variant = entryVariant(stage);
    const flip = variant.mirror;
    const L = (name) => (flip ? name.replace('Left', 'Right') : name);
    const R = (name) => (flip ? name.replace('Right', 'Left') : name);
    const other = (name) => (name.includes('Left') ? name.replace('Left', 'Right') : name.replace('Right', 'Left'));
    const split = (wave) => (variant.split && wave.length === 1
      ? [[wave[0][0], wave[0][1].filter((_, i) => i % 2 === 0)], [other(wave[0][0]), wave[0][1].filter((_, i) => i % 2 === 1)]]
      : wave);
    return formationWavesOf(L, R).map(split);
  }

  function formationWavesOf(L, R) {
    return [
      [[L('topLeft'), [['moth', 1, 4], ['moth', 1, 5], ['moth', 2, 4], ['moth', 2, 5]]],
        [R('topRight'), [['bug', 3, 4], ['bug', 3, 5], ['bug', 4, 4], ['bug', 4, 5]]]],
      [[L('sideLeft'), [['boss', 0, 3], ['moth', 1, 3], ['boss', 0, 4], ['moth', 2, 3], ['boss', 0, 5], ['moth', 1, 6], ['boss', 0, 6], ['moth', 2, 6]]]],
      [[R('sideRight'), [['moth', 1, 2], ['moth', 1, 7], ['moth', 2, 2], ['moth', 2, 7], ['moth', 1, 1], ['moth', 1, 8], ['moth', 2, 1], ['moth', 2, 8]]]],
      [[R('topRight'), [['bug', 3, 3], ['bug', 3, 6], ['bug', 4, 3], ['bug', 4, 6], ['bug', 3, 2], ['bug', 3, 7], ['bug', 4, 2], ['bug', 4, 7]]]],
      [[L('topLeft'), [['bug', 3, 1], ['bug', 3, 8], ['bug', 4, 1], ['bug', 4, 8], ['bug', 3, 0], ['bug', 3, 9], ['bug', 4, 0], ['bug', 4, 9]]]],
    ];
  }

  function challengeWaves(stage) {
    const k = Math.floor((stage - 3) / 4) % 3;
    const pairs = [['swoopL', 'swoopR'], ['sideL', 'sideR'], ['figL', 'figR']];
    const [a, b] = pairs[k];
    const [c, d] = pairs[(k + 1) % 3];
    const row = (kinds) => kinds.map((kind) => [kind, -1, -1]);
    return [
      [[a, row(['bug', 'bug', 'bug', 'bug'])], [b, row(['moth', 'moth', 'moth', 'moth'])]],
      [[c, row(['boss', 'moth', 'boss', 'moth', 'moth', 'moth', 'moth', 'moth'])]],
      [[d, row(['moth', 'moth', 'moth', 'moth', 'boss', 'moth', 'boss', 'moth'])]],
      [[b, row(['bug', 'bug', 'bug', 'bug', 'bug', 'bug', 'bug', 'bug'])]],
      [[a, row(['bug', 'bug', 'bug', 'bug', 'bug', 'bug', 'bug', 'bug'])]],
    ];
  }

  // ------------------------------------------------------------- the game

  // ------------------------------------------------------------- difficulty
  //
  // Each stage has a level. Stages come in groups of 4: three sprints and a
  // bonus stage (1, 2, [3]; 4, 5, 6, [7]; 8, 9, 10, [11] ...). The first
  // group has only two sprints. Inside a group the level rises by
  // LEVEL.perStage a sprint; each group starts LEVEL.perGroup above the last
  // group's start. perGroup is more than perStage (stage 4 is harder than
  // stage 2) and less than 2 * perStage (stage 8 is easier than stage 6): a
  // breather after each bonus stage from the second group on. Past
  // LEVEL.knee the level rises at LEVEL.late of its pace, so late stages keep
  // getting harder, slowly, until each pressure reaches its fair limit
  // (about stage 30). Two players add LEVEL.twoPlayers from stage 2, since
  // two ships shoot twice as much of a wave down while it flies in.
  const LEVEL = { perStage: 0.55, perGroup: 1.0, knee: 2.4, late: 0.5, twoPlayers: 1.2 };   // twoPlayers was 0.25 while the ships blocked each other.

  // Each pressure, by level: [level it starts at, value there, rise per level, fair limit].
  // A pressure is off (0) below its start level. Levels: stage 1 = 0, 2 = 0.55,
  // 4 = 1.0, 5 = 1.55, 6 = 2.1, 8 = 2.0, 10 = 2.75 (all for one player). Tune here.
  const CURVE = {
    speed:     [0, 0.85, 0.18, 1.45],   // x110 px/s for flight and dives.
    diveEvery: [0, 2.0, -0.40, 0.55],   // s between two dives once the formation is full.
    maxDivers: [0, 1, 1.5, 5],          // Dives at once (escorts not counted): 1 on stages 1-2, 2 at 4, 3 at 5, 4 at 6.
    shots:     [0, 1, 0.33, 3],         // Shots that one diver can fire; the fraction is the chance of one more.
    shotSpeed: [0, 100, 6, 150],       // px/s of an enemy shot.
    entryFire: [0.5, 0.2, 0.1, 0.5],    // Chance that an enemy fires once while it flies in: stage 2 on.
    breakOff:  [1.2, 0.12, 0.08, 0.35], // Chance that an enemy dives at the end of its fly-in instead of going to its slot: stage 5 on.
  };

  // Fairness limits, the same on every stage.
  const FAIR = {
    lowestFireY: 115,   // No enemy fires from lower than this: a shot has 55 px (0.37 s at the fastest) to be dodged.
    maxShots: 6,        // Enemy shots on screen at once. 6 shots in a 200 px field always leave a gap a ship fits in.
    spawnGrace: 1.2,    // s after a ship comes in in which no enemy fires at it, crashes into it or captures it.
  };

  /** The level of a stage, for `players` players (1 or 2). */
  function stageLevel(stage, players = 1) {
    const group = Math.floor(stage / 4);
    const inGroup = (stage % 4) - (group === 0 ? 1 : 0);   // 0, 1, 2 are sprints; 3 is the bonus stage.
    let level = LEVEL.perGroup * group + LEVEL.perStage * inGroup;
    if (level > LEVEL.knee) level = LEVEL.knee + (level - LEVEL.knee) * LEVEL.late;
    // Stage 1 teaches, so it is the same for two players. The two-player lift then comes in over
    // stages 2, 4 and 5 (TWO_PLAYERS_RAMP), not all at once on stage 2.
    return level + (players > 1 && stage > 1 ? LEVEL.twoPlayers * (TWO_PLAYERS_RAMP[stage] ?? 1) : 0);
  }

  // The share of LEVEL.twoPlayers on the first sprints; from stage 6 on it is all of it.
  const TWO_PLAYERS_RAMP = { 2: 0.3, 4: 0.5, 5: 0.8 };

  // Stage 1 teaches: fewer divers at once and more time between dives than CURVE gives at level 0.
  // Only stage 1 (for one or two players); CURVE starts again at stage 2.
  const STAGE_ONE = { maxDivers: 1, diveEvery: 2.6 };
  // The first sprints after stage 1 bring their threats in over stages 2, 4 and 5 instead of all at
  // once on stage 2. Stage 2: the beam (rarer) and fire during the fly-in; no 2nd shot yet. Stage 4: the
  // 2nd shot starts at half its chance, and the dive gap shrinks a little less. `shotShare` scales the
  // chance of the 2nd shot; `diveEvery` is the shortest dive gap there.
  const STAGE_TWO = { diveEvery: 1.9, beamChance: 0.25, shotShare: 0 };
  const STAGE_FOUR = { diveEvery: 1.85, shotShare: 0.5 };

  /** The difficulty of a stage: each pressure of CURVE at the stage's level. */
  function difficulty(stage, players = 1) {
    const level = stageLevel(stage, players);
    const early = stage === 2 ? STAGE_TWO : stage === 4 ? STAGE_FOUR : {};
    const at = ([start, base, rise, limit]) => {
      if (level < start) return start === 0 ? base : 0;
      const v = base + rise * (level - start);
      return rise < 0 ? Math.max(limit, v) : Math.min(limit, v);
    };
    return {
      level,
      speed: at(CURVE.speed),
      diveEvery: stage === 1 ? STAGE_ONE.diveEvery : Math.max(early.diveEvery || 0, at(CURVE.diveEvery)),
      maxDivers: stage === 1 ? STAGE_ONE.maxDivers : Math.floor(at(CURVE.maxDivers) + 1e-9),
      shots: Math.floor(at(CURVE.shots) + 1e-9),
      // The fraction of CURVE.shots is the chance that a diver gets one more shot, so the 2nd (and 3rd) shot
      // comes in over several stages, not all at once on one stage.
      extraShot: (early.shotShare ?? 1) * (at(CURVE.shots) - Math.floor(at(CURVE.shots) + 1e-9)),
      shotSpeed: at(CURVE.shotSpeed),
      entryFire: at(CURVE.entryFire),
      breakOff: at(CURVE.breakOff),
      // No capture beam on stage 1: the beam is one of stage 2's new threats.
      beamChance: stage === 1 ? 0 : stage === 2 ? STAGE_TWO.beamChance : 0.5,
    };
  }

  /** Make a ship for player `index`. `count` is how many players play (for the start place). */
  function makeShip(index, count) {
    return {
      index, playing: true, x: startX(index, count), dx: 0, state: 'alive', reserve: START_RESERVE,
      subs: [], power: null, shield: false, respawn: 0, score: 0, nextExtra: EXTRA_LIVES.first,
      shotsFired: 0, hits: 0, buffer: 0, challengeHits: 0,
    };
  }

  function startX(index, count) {
    return count > 1 ? FIELD.center + (index === 0 ? -30 : 30) : FIELD.center;
  }

  /**
   * Make a game. `options`: players (a list of true/false, one for each
   * player who plays), rng (a function from 0 to 1), stage (the first stage).
   */
  function createGame(options) {
    const joined = options.players;
    const count = joined.filter(Boolean).length;
    const ships = joined.map((isIn, index) => {
      const ship = makeShip(index, count);
      if (!isIn) { ship.playing = false; ship.state = 'none'; }
      return ship;
    });
    const game = {
      rng: options.rng, dropRng: options.dropRng || seeded(0x5eed), ships, enemies: [], shots: [], enemyShots: [], captive: null, capsule: null,
      stage: (options.stage || 1) - 1, phase: 'intro', phaseTime: 0, time: 0, waves: [], waveIndex: 0, waveTime: 0,
      diveTimer: 0, nextId: 1, formationTime: 0, settled: false, challenge: false, challengeKills: 0, results: null, events: [],
    };
    startStage(game);
    return game;
  }

  /** Begin the next stage: its banner, then its waves. */
  function startStage(game) {
    game.stage += 1;
    game.challenge = isChallenge(game.stage);
    game.diff = difficulty(game.stage, game.ships.filter((ship) => ship.playing).length);
    game.phase = 'intro';
    game.phaseTime = 0;
    game.enemies = [];
    game.enemyShots = [];
    game.waves = game.challenge ? challengeWaves(game.stage) : formationWaves(game.stage);
    game.waveIndex = 0;
    game.waveTime = 0;
    game.spawnQueue = [];
    game.diveTimer = 0;
    game.formationTime = 0;
    game.settled = false;
    game.challengeKills = 0;
    game.results = null;
    game.ships.forEach((ship) => { ship.challengeHits = 0; });
    game.captive = null;   // A stage ends only when no captor and no freed ship is left.
    PU().startStageDrops(game);
    emit(game, { type: 'stage', stage: game.stage, challenge: game.challenge });
  }

  function emit(game, event) {
    game.events.push(event);
  }

  /** The place of a formation slot now: the formation sways while it fills, then breathes. */
  function slotPos(game, row, column) {
    const t = game.formationTime;
    const offset = column - (FORMATION.columns - 1) / 2;
    let spread = 1;
    let sway = 0;
    if (game.settled) {
      spread = 1 + FORMATION.breathe * (0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / FORMATION.breathePeriod));
    } else {
      const phase = (t / FORMATION.swayPeriod) % 1;
      sway = FORMATION.sway * (phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase);
    }
    const y = FORMATION.rowY[row] + (game.settled ? (spread - 1) * (row - 2) * 12 : 0);
    return [FIELD.center + offset * FORMATION.spacingX * spread + sway, y];
  }

  /** Put the members of the next wave in the spawn queue. */
  function launchWave(game) {
    const wave = game.waves[game.waveIndex];
    game.waveIndex += 1;
    game.waveTime = 0;
    wave.forEach(([pathName, members]) => {
      members.forEach(([kind, row, column], order) => {
        game.spawnQueue.push({ at: order * 0.13, kind, row, column, path: pathName, wave: game.waveIndex });
      });
    });
  }

  function spawn(game, item) {
    const kind = KINDS[item.kind];
    const path = (game.challenge ? CHALLENGE_PATHS : ENTRY)[item.path];
    const enemy = {
      id: game.nextId++, kind: item.kind, hp: kind.hp, row: item.row, column: item.column, wave: item.wave,
      x: path[0][0], y: path[0][1], angle: 90, state: game.challenge ? 'fly' : 'enter', path, pi: 0, t: 0,
      vx: 0, vy: 0, leader: null, escorts: [], escortsShot: 0, shotsLeft: 0, shotTimer: 0, targetX: 0, beam: null, side: 1,
    };
    game.enemies.push(enemy);
  }

  /** Move `enemy` along its path by `distance`. Return true when the path ends. */
  function follow(enemy, distance, ox = 0, oy = 0) {
    const path = enemy.path;
    while (distance > 0 && enemy.pi < path.length - 1) {
      const [nx, ny] = path[enemy.pi + 1];
      const tx = nx + ox;
      const ty = ny + oy;
      const dx = tx - enemy.x;
      const dy = ty - enemy.y;
      const d = Math.hypot(dx, dy);
      if (d <= distance) {
        enemy.x = tx;
        enemy.y = ty;
        distance -= d;
        enemy.pi += 1;
        if (d > 0.01) enemy.angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      } else {
        enemy.x += (dx / d) * distance;
        enemy.y += (dy / d) * distance;
        enemy.angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        distance = 0;
      }
    }
    return enemy.pi >= path.length - 1;
  }

  /** Move `enemy` toward (tx, ty) at `speed`. Return true when it arrives. */
  function moveTo(enemy, tx, ty, speed) {
    const dx = tx - enemy.x;
    const dy = ty - enemy.y;
    const d = Math.hypot(dx, dy);
    const step = speed * DT;
    if (d <= step) {
      enemy.x = tx;
      enemy.y = ty;
      return true;
    }
    enemy.x += (dx / d) * step;
    enemy.y += (dy / d) * step;
    enemy.angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    return false;
  }

  const DIVING = new Set(['peel', 'dive', 'escort', 'toBeam', 'beam']);

  /** The ships that play now and can be hit. */
  function liveShips(game) {
    return game.ships.filter((ship) => ship.state === 'alive');
  }

  // Two single ships closer than SPREAD px are shown SPREAD px apart, so that neither hides the other.
  // Each ship's offset `dx` from its true place moves at most SPREAD_EASE px a step, so that the two never
  // jump when they meet, cross or part. The hits, the beam and the ship's own shots use the shown place:
  // what a player sees hit is what is hit.
  const SPREAD = 8;
  const SPREAD_EASE = 0.6;

  /** The lowest and highest x of a ship's middle in the field. */
  function shipBounds(ship) {
    // With a subagent on a side, the ship keeps room for it there.
    const room = (side) => ((ship.subs || []).some((sub) => sub.side === side) ? PU().SUB.gap + PU().SUB.wall : SHIP.width / 2);
    return [FIELD.left + room(-1), FIELD.right - room(1)];
  }

  /** Where a ship is shown (and hit): its true place moved by its spread offset, inside the field. */
  function shownX(ship) {
    const [lo, hi] = shipBounds(ship);
    return clamp(ship.x + (ship.dx || 0), lo, hi);
  }

  /** Move each live ship's spread offset one step toward where it should be. */
  function spreadShips(game) {
    const live = liveShips(game);
    const target = new Map(game.ships.map((ship) => [ship, 0]));
    if (live.length === 2 && Math.abs(live[0].x - live[1].x) < SPREAD) {
      const [a, b] = live;
      // The left one: by the true places; at the same place, the one shown left now (Player 1 at first).
      const d = a.x - b.x;
      const aLeft = d < 0 || (d === 0 && (a.dx - b.dx < 0 || (a.dx === b.dx && a.index < b.index)));
      const [l, r] = aLeft ? [a, b] : [b, a];
      const [lo, hi] = shipBounds(l);
      const mid = clamp((a.x + b.x) / 2, lo + SPREAD / 2, hi - SPREAD / 2);
      target.set(l, mid - SPREAD / 2 - l.x);
      target.set(r, mid + SPREAD / 2 - r.x);
    }
    for (const ship of game.ships) {
      if (ship.state !== 'alive') { ship.dx = 0; continue; }
      ship.dx = (ship.dx || 0) + clamp(target.get(ship) - (ship.dx || 0), -SPREAD_EASE, SPREAD_EASE);
    }
  }

  /** The ship nearest to x, or null. */
  function nearestShip(game, x) {
    let best = null;
    for (const ship of liveShips(game)) if (!best || Math.abs(ship.x - x) < Math.abs(best.x - x)) best = ship;
    return best;
  }

  // ------------------------------------------------------------- dives

  /** Start a dive of a formation enemy: a loop out of the formation, then down at a ship. */
  function startDive(game, enemy, beam) {
    enemy.side = enemy.x < FIELD.center ? -1 : 1;
    const turn = enemy.side < 0 ? -180 : 180;
    enemy.path = turtle(0, 0, -90, [[38, turn]]);
    enemy.pi = 0;
    enemy.ox = enemy.x;
    enemy.oy = enemy.y;
    enemy.state = 'peel';
    enemy.beamDive = beam;
    enemy.escortsShot = 0;
    enemy.escorts = [];
    enemy.shotsLeft = game.challenge ? 0 : game.diff.shots + (game.diff.extraShot > 0 && game.rng() < game.diff.extraShot ? 1 : 0);
    enemy.shotTimer = 0;
    enemy.vx = 0;
    const target = beam ? pick(game.rng, liveShips(game).filter((ship) => !ship.subs.length)) : nearestShip(game, enemy.x);
    enemy.targetX = target ? target.x : FIELD.center;
    emit(game, { type: 'dive', id: enemy.id, kind: enemy.kind });
  }

  /** Pick the next enemies to dive, on the dive timer. */
  function scheduleDives(game) {
    const formed = game.enemies.filter((enemy) => enemy.state === 'form');
    const left = game.enemies.length;
    const divers = game.enemies.filter((enemy) => DIVING.has(enemy.state) && !enemy.leader).length;
    const every = left <= 6 ? Math.min(game.diff.diveEvery, 0.8) : game.diff.diveEvery;
    game.diveTimer += DT;
    if (game.diveTimer < every || !formed.length || !liveShips(game).length) return;
    // The last few dive faster (see stepEnemies) and more often, but one of them stays in the formation as a target.
    if (divers >= (left <= 6 ? Math.max(1, Math.min(left - 1, game.diff.maxDivers)) : game.diff.maxDivers)) return;
    game.diveTimer = 0;
    // The top rank is only 4 of 40, so it is picked more often than its share: the beam is the heart of the game.
    const bosses = formed.filter((other) => other.kind === 'boss');
    const enemy = bosses.length && game.rng() < BOSS_PICK ? pick(game.rng, bosses) : pick(game.rng, formed);
    if (enemy.kind !== 'boss') { startDive(game, enemy, false); return; }
    const singles = liveShips(game).filter((ship) => !ship.subs.length);   // A ship with subagents is not beamed.
    const beaming = game.enemies.some((other) => other.beamDive && DIVING.has(other.state));
    const canBeam = !game.captive && singles.length > 0 && !beaming && !enemy.captive;
    if (canBeam && game.rng() < game.diff.beamChance) { startDive(game, enemy, true); return; }
    startDive(game, enemy, false);
    // Up to two of the middle rank below it fly with it as escorts.
    const escorts = formed.filter((other) => other.kind === 'moth' && other.row === 1 && Math.abs(other.column - enemy.column) <= 1 && other !== enemy).slice(0, 2);
    escorts.forEach((escort, i) => {
      startDive(game, escort, false);
      escort.leader = enemy;
      escort.offset = [(i === 0 ? -1 : 1) * 11, 11];
      enemy.escorts.push(escort);
    });
  }

  /** Fire an enemy shot from `enemy` at the nearest ship. */
  function enemyFire(game, enemy) {
    const ship = nearestShip(game, enemy.x);
    if (!ship) return;
    const dy = Math.max(20, SHIP.y - enemy.y);
    const vx = clamp(((ship.x - enemy.x) * ENEMY_SHOT.speed) / dy, -ENEMY_SHOT.maxVx, ENEMY_SHOT.maxVx);
    game.enemyShots.push({ x: enemy.x, y: enemy.y + 4, vx, vy: ENEMY_SHOT.speed, kind: enemy.kind });
    emit(game, { type: 'enemyShot', by: enemy.kind, cause: 'shot' });
  }

  /**
   * Fire a shot from `enemy` within the fairness limits: not in a bonus
   * stage, not past the cap on screen, not at a ship that just came in, and
   * at the stage's shot speed (the aim stays the same: both parts scale).
   */
  function fireAt(game, enemy) {
    if (game.challenge || game.enemyShots.length >= FAIR.maxShots || enemy.y >= FAIR.lowestFireY) return;
    const ship = nearestShip(game, enemy.x);
    if (!ship || ship.safe > 0) return;
    const before = game.enemyShots.length;
    enemyFire(game, enemy);
    const shot = game.enemyShots[before];
    if (!shot) return;
    const k = game.diff.shotSpeed / ENEMY_SHOT.speed;
    shot.vx *= k;
    shot.vy *= k;
  }

  /** One step of an enemy that dives: the loop out, the fall at a ship, the beam, the way back. */
  function stepDiver(game, enemy, speed) {
    if (enemy.state === 'peel') {
      const done = follow(enemy, speed * DT, enemy.ox, enemy.oy);
      if (done) enemy.state = enemy.beamDive ? 'toBeam' : 'dive';
      return;
    }
    if (enemy.state === 'escort') return;   // Moved with its leader.
    if (enemy.state === 'toBeam') {
      if (moveTo(enemy, clamp(enemy.targetX, FIELD.left + 20, FIELD.right - 20), BEAM.y, speed)) {
        enemy.state = 'beam';
        enemy.beam = { t: 0, caught: null };
        enemy.angle = 90;
        emit(game, { type: 'beam', id: enemy.id });
      }
      return;
    }
    if (enemy.state === 'beam') {
      stepBeam(game, enemy);
      return;
    }
    // The fall: down at a steady speed, turning toward the target ship.
    const ship = nearestShip(game, enemy.x);
    if (ship && enemy.y < 130) enemy.targetX = ship.x;
    const steer = enemy.kind === 'bug' ? 1.2 : 1.8;
    const want = clamp((enemy.targetX - enemy.x) * steer, -60, 60);
    enemy.vx += clamp(want - enemy.vx, -120 * DT, 120 * DT);
    enemy.vy = speed * 0.9;
    enemy.x = clamp(enemy.x + enemy.vx * DT, FIELD.left + 4, FIELD.right - 4);
    enemy.y += enemy.vy * DT;
    enemy.angle = (Math.atan2(enemy.vy, enemy.vx) * 180) / Math.PI;
    if (enemy.shotsLeft > 0 && enemy.y > 50 && enemy.y < FAIR.lowestFireY) {
      enemy.shotTimer -= DT;
      if (enemy.shotTimer <= 0) {
        enemy.shotsLeft -= 1;
        enemy.shotTimer = 0.3;
        if (game.rng() < 0.8) fireAt(game, enemy);
      }
    }
    if (enemy.y > FIELD.height + 12) {
      // Out at the bottom: back in from the top, to its slot.
      enemy.y = -12;
      const [sx] = slotPos(game, enemy.row, enemy.column);
      enemy.x = sx;
      enemy.state = 'return';
      enemy.escorts.forEach((escort) => { if (escort.leader === enemy) escort.leader = null; });
      enemy.escorts = [];
    }
  }

  /** One step of a beam: it grows, holds and shrinks; a single ship in it is caught. */
  function stepBeam(game, enemy) {
    const beam = enemy.beam;
    beam.t += DT;
    if (beam.caught !== null) {
      const captive = game.captive;
      if (captive && captive.state === 'pulled') {
        captive.spin += DT * 10;
        const arrived = Math.abs(captive.y - (enemy.y - CAPTIVE_OFFSET)) < 1;
        captive.y = Math.max(enemy.y - CAPTIVE_OFFSET, captive.y - BEAM.pull * DT);
        captive.x += clamp(enemy.x - captive.x, -1, 1);
        if (arrived) {
          captive.state = 'held';
          enemy.captive = captive;
          enemy.state = 'return';
          enemy.beam = null;
          emit(game, { type: 'held', owner: captive.owner });
        }
      }
      return;
    }
    const full = beam.t > BEAM.grow && beam.t < BEAM.grow + BEAM.hold;
    if (full && !game.captive) {
      // The single ship nearest the beam's middle (two may overlap), not in its spawn grace.
      const ship = liveShips(game).filter((s) => !s.subs.length && !(s.safe > 0) && Math.abs(shownX(s) - enemy.x) < BEAM.halfWidth)
        .sort((a, b) => Math.abs(shownX(a) - enemy.x) - Math.abs(shownX(b) - enemy.x))[0];
      if (ship) {
        beam.caught = ship.index;
        const x = shownX(ship);
        game.captive = { owner: ship.index, x, y: SHIP.y, state: 'pulled', spin: 0, captor: enemy.id };
        loseShip(game, ship, 'captured');
        // `out`: that was the player's last ship (its playerOut came first, in this step).
        emit(game, { type: 'captured', player: ship.index, x, out: ship.state === 'out' });
        return;
      }
    }
    if (beam.t >= BEAM.grow + BEAM.hold + BEAM.shrink) {
      enemy.beam = null;
      enemy.state = 'return';
    }
  }

  /** How far the beam reaches now, from 0 to 1 (for the drawing and the tests). */
  function beamReach(enemy) {
    const beam = enemy.beam;
    if (!beam) return 0;
    if (beam.caught !== null) return 1;
    if (beam.t < BEAM.grow) return beam.t / BEAM.grow;
    if (beam.t < BEAM.grow + BEAM.hold) return 1;
    return Math.max(0, 1 - (beam.t - BEAM.grow - BEAM.hold) / BEAM.shrink);
  }

  /** One step of all enemies. */
  function stepEnemies(game) {
    // The last few of a stage fly faster: pressure rises as enemies run out.
    const speed = 110 * game.diff.speed * (!game.challenge && game.settled && game.enemies.length <= 6 ? 1.2 : 1);
    for (const enemy of game.enemies) {
      enemy.t += DT;
      if (enemy.state === 'enter') {
        // Fly-in fire: one shot, at most, from an enemy on its way in.
        if (enemy.entryShot === undefined) enemy.entryShot = game.rng() < game.diff.entryFire;
        if (enemy.entryShot && enemy.y > 40 && enemy.y < FAIR.lowestFireY - 10 && enemy.pi > 20) { enemy.entryShot = false; fireAt(game, enemy); }
        if (follow(enemy, speed * DT)) {
          enemy.state = 'toSlot';
          // Break-off: at the end of its fly-in, it dives at a ship instead, while there is room for one more diver.
          const divers = game.enemies.filter((other) => DIVING.has(other.state) && !other.leader).length;
          if (!game.challenge && liveShips(game).length && divers < game.diff.maxDivers && game.rng() < game.diff.breakOff) startDive(game, enemy, false);
        }
      } else if (enemy.state === 'toSlot' || enemy.state === 'return') {
        const [sx, sy] = slotPos(game, enemy.row, enemy.column);
        if (moveTo(enemy, sx, sy, speed * 1.1)) { enemy.state = 'form'; enemy.angle = -90; }
      } else if (enemy.state === 'form') {
        [enemy.x, enemy.y] = slotPos(game, enemy.row, enemy.column);
        enemy.angle = -90;
      } else if (enemy.state === 'fly') {
        if (follow(enemy, speed * 1.1 * DT)) enemy.gone = true;
      } else {
        stepDiver(game, enemy, speed);
      }
    }
    // Escorts fly in place beside their leader.
    for (const enemy of game.enemies) {
      if (!enemy.leader) {
        if (enemy.state === 'escort') enemy.state = 'dive';
        continue;
      }
      const leader = enemy.leader;
      if (enemy.state === 'dive') enemy.state = 'escort';
      if (enemy.state === 'escort') {
        if (leader.state === 'peel' || leader.state === 'dive') {
          moveTo(enemy, leader.x + enemy.offset[0], leader.y + enemy.offset[1], speed * 1.6);
          enemy.angle = leader.angle;
          if (leader.state === 'dive' && enemy.shotsLeft > 0 && enemy.y > 50 && enemy.y < FAIR.lowestFireY) {
            enemy.shotTimer -= DT;
            if (enemy.shotTimer <= 0) { enemy.shotsLeft -= 1; enemy.shotTimer = 0.35; if (game.rng() < 0.6) fireAt(game, enemy); }
          }
        } else {
          enemy.leader = null;
          enemy.state = 'dive';
          enemy.vx = 0;
        }
      }
    }
    // A held captive stays above its captor.
    const captive = game.captive;
    if (captive && captive.state === 'held') {
      const captor = game.enemies.find((enemy) => enemy.id === captive.captor);
      if (captor && DIVING.has(captor.state)) {
        // In a dive the captive trails its captor and swings wide in a turn: then a shot can hit it.
        captive.x += clamp(captor.x - captive.x, -CAPTIVE_TRAIL * DT, CAPTIVE_TRAIL * DT);
        captive.y = captor.y - CAPTIVE_OFFSET;
      } else if (captor) {
        captive.x = captor.x;
        captive.y = captor.y - CAPTIVE_OFFSET;
      }
    }
    game.enemies = game.enemies.filter((enemy) => !enemy.gone);
  }

  // ------------------------------------------------------------- the ships

  /** Add points to a player, with the extra ships at the score steps. */
  function addScore(game, ship, points) {
    ship.score += points;
    while (ship.score >= ship.nextExtra) {
      ship.reserve += 1;
      ship.nextExtra = ship.nextExtra === EXTRA_LIVES.first ? EXTRA_LIVES.second : ship.nextExtra + EXTRA_LIVES.every;
      emit(game, { type: 'extraLife', player: ship.index });
    }
  }

  /** A ship is lost (hit, or caught by a beam): the next ship comes after a wait, or the player is out. */
  function loseShip(game, ship, why, by, cause) {
    const x = shownX(ship);
    PU().onShipLost(ship);
    ship.dx = 0;
    ship.respawn = 0;
    if (ship.reserve > 0) {
      ship.reserve -= 1;
      ship.state = 'waiting';
    } else {
      ship.state = 'out';
      emit(game, { type: 'playerOut', player: ship.index });
    }
    emit(game, why === 'hit' ? { type: 'shipLost', player: ship.index, x, why, by, cause } : { type: 'shipLost', player: ship.index, x, why });
  }

  /** Read one player's input for this step: move, and fire (with a short buffer for an early press). */
  function stepShip(game, ship, input) {
    if (ship.state === 'waiting') {
      ship.respawn += DT;
      const quiet = !game.enemies.some((enemy) => DIVING.has(enemy.state)) && !(game.captive && game.captive.state === 'pulled') && game.enemyShots.length === 0;
      // After the longest wait it comes in anyway, but never into a shot or a diver about to reach the row.
      const x = startX(ship.index, game.ships.filter((s) => s.playing).length);
      const near = (o) => o.y > SHIP.y - 60 && Math.abs(o.x - x) < 24;
      const clear = !game.enemyShots.some(near) && !game.enemies.some((enemy) => DIVING.has(enemy.state) && near(enemy));
      if ((ship.respawn >= RESPAWN.wait && quiet) || (ship.respawn >= RESPAWN.max && clear) || game.phase === 'intro') {
        ship.state = 'alive';
        ship.safe = FAIR.spawnGrace;
        ship.x = startX(ship.index, game.ships.filter((s) => s.playing).length);
        ship.dx = 0;
        emit(game, { type: 'respawn', player: ship.index });
      }
      return;
    }
    if (ship.state !== 'alive') return;
    if (ship.safe > 0) ship.safe -= DT;
    const [lo, hi] = shipBounds(ship);
    ship.x = clamp(ship.x + (input.x || 0) * SHIP.speed * DT, lo, hi);
    // Two ships pass through each other: blocking pinned a ship that dodged toward its partner. game.js
    // marks each ship in its player's color while they overlap, so neither player loses theirs.
    if (input.fire || PU().autoFire(ship, input)) ship.buffer = SHOT.buffer;
    else if (ship.buffer > 0) ship.buffer -= 1;
    if (ship.buffer <= 0 || game.phase === 'results' || game.phase === 'clear') return;
    // A volley is the ship's shot and its subagents' small shots; the limit counts the ship's own.
    const volleys = game.shots.filter((shot) => shot.owner === ship.index && !shot.small).length;
    if (volleys >= PU().shotLimit(ship, SHOT.perShip)) return;
    ship.buffer = 0;
    const shots = PU().volley(ship, shownX(ship), SHIP.y - SHIP.height / 2);
    game.shots.push(...shots);
    ship.shotsFired += shots.length;
    emit(game, { type: 'shot', player: ship.index, subs: ship.subs.length });
  }

  /** The box of a ship at its shown place: [[left, right]] in x. */
  function shipHalves(ship) {
    const x = shownX(ship);
    return [[x - SHIP.hitW / 2, x + SHIP.hitW / 2]];
  }

  /** A ship is hit at x, by an enemy of kind `by`, with `cause` 'shot' or 'crash'; a shield takes the hit. */
  function hitShip(game, ship, x, by, cause) {
    if (PU().shieldTakes(game, ship, x, by, cause)) return;
    loseShip(game, ship, 'hit', by, cause);
  }

  /** Return the ship whose box takes in (x, y) with a margin; of two that overlap, the one whose box middle is nearer x. */
  function shipAt(game, x, y, marginX, marginY) {
    if (Math.abs(y - SHIP.y) > SHIP.hitH / 2 + marginY) return null;
    let best = null;
    let bestDistance = Infinity;
    for (const ship of liveShips(game)) {
      for (const [l, r] of shipHalves(ship)) {
        const distance = Math.abs(x - (l + r) / 2);
        if (x >= l - marginX && x <= r + marginX && distance < bestDistance) { best = ship; bestDistance = distance; }
      }
    }
    return best;
  }

  // ------------------------------------------------------------- hits

  /** An enemy is hit by a shot of `ship`. */
  function hitEnemy(game, enemy, ship) {
    enemy.hp -= 1;
    ship.hits += 1;
    if (enemy.hp > 0) {
      emit(game, { type: 'damage', id: enemy.id, x: enemy.x, y: enemy.y, player: ship.index });
      return;
    }
    killEnemy(game, enemy, ship);
  }

  /** An enemy is destroyed, by a shot of `ship` or by a crash into it. */
  function killEnemy(game, enemy, ship) {
    const kind = KINDS[enemy.kind];
    const diving = DIVING.has(enemy.state) || enemy.state === 'fly';
    let points = diving ? kind.diveScore : kind.score;
    if (enemy.kind === 'boss' && diving && !game.challenge) points = BOSS_ESCORT_SCORES[enemy.escortsShot];
    if (game.challenge) points = kind.diveScore;
    if (enemy.leader) enemy.leader.escortsShot = Math.min(2, enemy.leader.escortsShot + 1);
    enemy.escorts.forEach((escort) => { if (escort.leader === enemy) escort.leader = null; });
    if (ship) addScore(game, ship, points);
    enemy.gone = true;
    if (game.challenge) {
      game.challengeKills += 1;
      if (ship) ship.challengeHits += 1;
    }
    emit(game, { type: 'kill', id: enemy.id, kind: enemy.kind, x: enemy.x, y: enemy.y, points, diving, player: ship ? ship.index : -1 });
    // A captor with a captive, destroyed anywhere (diving or in the formation): the captive is free and
    // flies home to its owner (stepCaptive).
    if (game.captive && game.captive.captor === enemy.id && game.captive.state !== 'freed') {
      const captive = game.captive;
      captive.state = 'freed';
      captive.rescuer = ship ? ship.index : captive.owner;
      emit(game, { type: 'freed', player: captive.rescuer, owner: captive.owner, x: captive.x, y: captive.y });
    }
    PU().onKill(game, enemy.x, enemy.y);
  }

  /** Move the shots and test what they hit. */
  function stepShots(game) {
    for (const shot of game.shots) {
      const y0 = shot.y;
      shot.y -= SHOT.speed * DT;
      PU().steerShot(game, shot);
      const ship = game.ships[shot.owner];
      // The player's shots pass through a captive ship: only its captor can be hit.
      for (const enemy of game.enemies) {
        if (enemy.gone || (shot.hitIds && shot.hitIds.includes(enemy.id))) continue;
        const kind = KINDS[enemy.kind];
        if (Math.abs(shot.x - enemy.x) <= kind.w / 2 + 1 && enemy.y + kind.h / 2 >= shot.y && enemy.y - kind.h / 2 <= y0) {
          hitEnemy(game, enemy, ship);
          // A SPEC shot goes on through everything in its path, each enemy hit once.
          if (shot.pierce) { shot.hitIds.push(enemy.id); continue; }
          shot.gone = true;
          break;
        }
      }
      if (shot.y < -8 || shot.x < FIELD.left - 4 || shot.x > FIELD.right + 4) shot.gone = true;
    }
    game.shots = game.shots.filter((shot) => !shot.gone);
    game.enemies = game.enemies.filter((enemy) => !enemy.gone);

    for (const shot of game.enemyShots) {
      shot.x += shot.vx * DT;
      shot.y += shot.vy * DT;
      const ship = shipAt(game, shot.x, shot.y, 1, 2);
      const sub = ship ? null : PU().subAt(game, shot.x, shot.y, 1, 2);
      if (ship) {
        shot.gone = true;
        // The spawn grace stops every shot, also one that was already flying when the ship came in.
        if (!(ship.safe > 0)) hitShip(game, ship, shot.x, shot.kind, 'shot');
      } else if (sub) {
        shot.gone = true;
        if (!(sub[0].safe > 0)) PU().loseSub(game, sub[0], sub[1], shot.kind, 'shot');
      }
      if (shot.y > FIELD.height + 6) shot.gone = true;
    }
    game.enemyShots = game.enemyShots.filter((shot) => !shot.gone);

    // An enemy that crashes into a ship: both are lost.
    for (const enemy of game.enemies) {
      const kind = KINDS[enemy.kind];
      const ship = shipAt(game, enemy.x, enemy.y, kind.w / 2 - 1, kind.h / 2 - 1);
      // A ship in its spawn grace is not hit by a crash either: the diver flies through it.
      if (ship && enemy.state !== 'form' && !(ship.safe > 0)) {
        const x = enemy.x;
        killEnemy(game, enemy, ship);
        hitShip(game, ship, x, enemy.kind, 'crash');
        continue;
      }
      // A diver that meets a subagent: both are lost.
      const sub = enemy.state !== 'form' && !enemy.gone ? PU().subAt(game, enemy.x, enemy.y, kind.w / 2 - 1, kind.h / 2 - 1) : null;
      if (sub && !(sub[0].safe > 0)) {
        killEnemy(game, enemy, sub[0]);
        PU().loseSub(game, sub[0], sub[1], enemy.kind, 'crash');
      }
    }
    game.enemies = game.enemies.filter((enemy) => !enemy.gone);
  }

  /** Move a freed or leaving captive. */
  function stepCaptive(game) {
    const captive = game.captive;
    if (!captive) return;
    captive.spin = (captive.spin || 0) + DT * 8;
    if (captive.state === 'leaving') {
      captive.y -= 80 * DT;
      if (captive.y < -16) game.captive = null;
      return;
    }
    if (captive.state !== 'freed') return;
    // A freed ship always flies home to its owner. With its owner's ship alive it docks there and turns
    // into the pair of subagents; when the owner already has both, or has no ship in play (waiting for
    // the next one, or out), it goes back to the owner's reserve: a ship of a player who was out brings
    // that player back in.
    const owner = game.ships[captive.owner];
    const alive = owner.state === 'alive';
    const tx = alive ? shownX(owner) : startX(owner.index, game.ships.filter((s) => s.playing).length);
    const dx = tx - captive.x;
    const dy = SHIP.y - captive.y;
    const d = Math.hypot(dx, dy);
    const step = 90 * DT;
    if (d > step + 1) {
      captive.x += (dx / d) * step;
      captive.y += (dy / d) * step;
      return;
    }
    game.captive = null;
    if (alive && owner.subs.length < 2) {
      PU().addSubagents(owner, captive.x, captive.y);
      emit(game, { type: 'subagents', player: owner.index, from: 'freed', x: captive.x });
      return;
    }
    const wasOut = owner.state === 'out';
    owner.reserve += 1;
    if (wasOut) { owner.state = 'waiting'; owner.respawn = 0; owner.reserve -= 1; }
    emit(game, { type: 'shipBack', player: owner.index, back: wasOut, x: captive.x });
  }

  // ------------------------------------------------------------- the step

  /** True when the waves of the stage are all out and every enemy is gone. */
  function stageDone(game) {
    const spawning = game.waveIndex < game.waves.length || game.spawnQueue.length > 0;
    const captiveBusy = game.captive && (game.captive.state === 'freed' || game.captive.state === 'pulled');
    return !spawning && game.enemies.length === 0 && !captiveBusy;
  }

  /** Spawn the waves of a stage: the next wave comes when the last one has flown its path. */
  function stepWaves(game) {
    game.waveTime += DT;
    game.spawnQueue = game.spawnQueue.filter((item) => {
      if (game.waveTime < item.at) return true;
      spawn(game, item);
      return false;
    });
    if (game.waveIndex >= game.waves.length) {
      if (!game.challenge && !game.settled && game.spawnQueue.length === 0 && game.enemies.every((enemy) => enemy.state !== 'enter' && enemy.state !== 'toSlot')) {
        game.settled = true;
        game.formationTime = 0;
      }
      return;
    }
    const previous = game.enemies.filter((enemy) => enemy.wave === game.waveIndex);
    const flown = previous.every((enemy) => enemy.state !== 'enter' && (game.challenge ? enemy.pi > enemy.path.length * 0.45 : true));
    if (game.waveIndex === 0 || (game.spawnQueue.length === 0 && (flown || game.waveTime > 5))) launchWave(game);
  }

  /** Do one step of the game. `inputs[i]` is { x: -1, 0 or 1, fire: true in the step of a press }. Return the events. */
  function step(game, inputs) {
    game.events = [];
    game.time += DT;
    game.phaseTime += DT;
    game.formationTime += DT;
    if (game.phase === 'over') return game.events;
    game.ships.forEach((ship, i) => stepShip(game, ship, inputs[i] || {}));
    spreadShips(game);
    PU().stepSubs(game);
    PU().stepPowers(game);
    if (game.phase === 'intro') {
      if (game.phaseTime >= PHASE_SECONDS.intro) { game.phase = 'play'; game.phaseTime = 0; }
    } else if (game.phase === 'play') {
      stepWaves(game);
      if (!game.challenge && game.settled) scheduleDives(game);
      if (stageDone(game)) {
        game.phase = game.challenge ? 'results' : 'clear';
        game.phaseTime = 0;
        if (game.challenge) finishChallenge(game);
        else emit(game, { type: 'clear', stage: game.stage });
      }
    } else if (game.phase === 'clear' || game.phase === 'results') {
      // With every player out, no next stage starts: the game ends on the stage it was lost on.
      const allOut = game.ships.filter((ship) => ship.playing).every((ship) => ship.state === 'out');
      if (game.phaseTime >= PHASE_SECONDS[game.phase] && game.enemyShots.length === 0 && !allOut) startStage(game);
    }
    stepEnemies(game);
    stepShots(game);
    stepCaptive(game);
    PU().stepCapsule(game);
    const playing = game.ships.filter((ship) => ship.playing);
    if (playing.every((ship) => ship.state === 'out')) {
      game.outTime = (game.outTime || 0) + DT;
      if (game.outTime >= PHASE_SECONDS.out) {
        game.phase = 'over';
        game.phaseTime = 0;
        emit(game, { type: 'gameOver' });
      }
    }
    return game.events;
  }

  /** The bonus stage is over: pay each player who plays its bonus. */
  function finishChallenge(game) {
    const perfect = game.challengeKills >= CHALLENGE.enemies;
    game.results = { hits: game.challengeKills, perfect, bonus: [] };
    for (const ship of game.ships) {
      if (!ship.playing || ship.state === 'out') { game.results.bonus.push(0); continue; }
      const bonus = perfect ? CHALLENGE.perfect : ship.challengeHits * CHALLENGE.perHit;
      game.results.bonus.push(bonus);
      addScore(game, ship, bonus);
    }
    emit(game, { type: 'results', hits: game.challengeKills, perfect });
  }

  /** The shots, hits and hit ratio of a player, for the end screen. */
  function stats(ship) {
    const ratio = ship.shotsFired ? (100 * ship.hits) / ship.shotsFired : 0;
    return { shots: ship.shotsFired, hits: ship.hits, ratio: Math.round(ratio * 10) / 10 };
  }

  Object.assign(BB, {
    DT, FIELD, SHIP, SHOT, LEVEL, CURVE, FAIR, STAGE_ONE, STAGE_TWO, STAGE_FOUR, TWO_PLAYERS_RAMP, stageLevel, difficulty, ENTRY_VARIANTS, KINDS, FORMATION, BEAM, CAPTIVE_OFFSET, EXTRA_LIVES, CHALLENGE, BOSS_ESCORT_SCORES, PHASE_SECONDS,
    SPREAD, SPREAD_EASE, shownX, CAPTIVE_TRAIL, seeded, isChallenge, createGame, step, stats, beamReach, slotPos, startDive, DIVING,
  });
})();
