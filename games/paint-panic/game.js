// Paint Panic: four painters run on a floor of tiles and each tile gets the
// color of the last painter on it. After 45 seconds, the color with the most
// tiles wins. A white star makes a big splat of paint. One to four players;
// robots are the painters that no player has.
//
// The painters move from tile to tile. A turn that a player presses a little
// early waits for the next tile (input buffer), and a turn that comes a
// little late still turns at the tile just passed, so no corner is missed.
// The music is in time with the round: the count-in is the first bar of the
// main song, and the ticks of the last 10 seconds fall on its beats.
// The menu shows a video of this game (demo.webm); with ?attract=1 the game
// also plays itself with four robots.

// Time, in seconds.
const ROUND_SECONDS = 45;
const LAST_SECONDS = 10;            // The clock is red, ticks, and the music is more intense.
const ALARM_SECONDS = 3;            // The ticks go up a fourth in this last part.
const BEATS_PER_SECOND = 2;         // The main song is at 120 beats a minute.
const COUNT_IN_BEATS = 4;           // The count-in is one bar: 3, 2, 1 on beats 1 to 3, a run on beat 4.
const END_BEAT = COUNT_IN_BEATS + ROUND_SECONDS * BEATS_PER_SECOND;   // The beat of the main song that ends the round.
const GO_SHOW_SECONDS = 0.6;        // "GO!" stays this long after the start.
const LABEL_SECONDS = 3;            // The "P1" labels show this long after the start.
const END_HOLD_SECONDS = 0.9;       // "TIME!" shows this long before the count of the shares.
const TALLY_PERCENT_PER_SECOND = 22;
const TALLY_STEP_PERCENT = 4;       // One tick of the count for each this many percent.
const JINGLE_DELAY_SECONDS = 0.45;  // The end jingle starts this long after the winner's hit.
const OVER_LOCK_SECONDS = 0.8;      // After the winner's hit, a press starts a new game after this time.
const OVER_IDLE_SECONDS = 30;
const ATTRACT_RESTART_SECONDS = 6;  // In a demo, a new round starts this long after the winner's hit.

// The floor.
const TILE = 12;                    // The size of one tile in game pixels.
const COLUMNS = 24;
const ROWS = 12;
const TILE_COUNT = COLUMNS * ROWS;
const FLOOR_X = (Kit.WIDTH - COLUMNS * TILE) / 2;
const FLOOR_Y = 30;
const NO_OWNER = -1;

// The painters.
const PAINTERS = 4;
const PAINTER_RADIUS = 5;
const HUMAN_TILES_PER_SECOND = 6.5;
const ROBOT_SPEED_FACTOR = 0.82;    // Robots are slower than people, so that a person can beat them.
const PAINT_POINT = 0.5;            // A painter paints the next tile when it is this far into the move.
const LATE_TURN = 0.2;              // Part of a tile past its center in which a turn still turns at that tile.
const TURN_SQUASH = 0.3;
const START_STRETCH = -0.2;
const STOP_SQUASH = 0.15;
const PAINT_SOUND_EVERY = 2;        // In a run of new tiles, the first tile and each 2nd one make the paint sound (a texture).
const RUN_BREAK_SECONDS = 0.35;     // A run of new tiles ends after this time with no new tile.
const START_TILES = [[2, 2], [COLUMNS - 3, ROWS - 3], [COLUMNS - 3, 2], [2, ROWS - 3]];
// The pitch of each painter's sounds, in semitones: B-flat, D, F, G.
const PAINTER_PITCH = [0, 4, 7, 9];
const DIRECTIONS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
// The direction of each stick button of Kit.BUTTON.
const STICK_BUTTONS = [[Kit.BUTTON.right, 1, 0], [Kit.BUTTON.left, -1, 0], [Kit.BUTTON.down, 0, 1], [Kit.BUTTON.up, 0, -1]];

// Robots. Each color has its own way to paint, so that four robots look different.
const ROBOT_THINK_SECONDS = 1.2;    // A robot chooses a new goal at least this often.
const ROBOT_STAR_NOTICE = 0.5;      // A robot sees a new star after this time.
const ROBOT_STAR_REACH = 7;         // A robot goes for a star this many steps away or nearer.
const ROAMER_STAR_REACH = 11;       // The roamer wanders, but it hunts stars from further away.
const ROBOT_STYLES = ['rows', 'columns', 'thief', 'roamer'];
const THIEF_GAP = 4;                // The thief takes no leader's tiles this many steps from the leader or nearer.

// Stars and splats.
const STAR_SECONDS = 5;             // Time between two stars.
const FIRST_STAR_SECONDS = 2.5;
const STAR_LIMIT = 2;               // Most stars on the floor at one time.
const STAR_CLEAR_TILES = 3;         // A star appears at least this many steps from each painter.
const SPLAT_RADIUS = 3.2;           // In tiles.
const SPLAT_RING_SECONDS = 0.035;   // The paint of a splat reaches one tile further in this time.
const SPLAT_SHAKE = 3;              // Game pixels.
const RING_SECONDS = 0.3;

// Look.
const TILE_POP_SECONDS = 0.16;
const BAR_EASE_SECONDS = 0.12;      // Time constant of the score bar.
const LEAD_MARGIN = 3;              // A painter takes the lead with this many tiles more than the leader.
const LEAD_QUIET_SECONDS = 3;       // No lead sound in the first seconds of a round.
const LEAD_SOUND_SECONDS = 1.5;     // Two lead sounds are at least this far apart.
const TICK_BOUNCE_SECONDS = 0.15;
const COLORS = [1, 2, 3, 4].map(Kit.playerColor);
const FLOOR_COLORS = ['#2f6fae', '#b08e22', '#b3306e', '#2f9a6c'];
const EMPTY_COLORS = ['#262133', '#2c2640'];
const INK = '#15121f';
const CROWN = ['#.#.#', '#####', '#####'];
// The degrees of the B-flat major scale, in semitones: the ticks of the count go up it.
const COLOR_NAMES = ['BLUE', 'YELLOW', 'PINK', 'GREEN'];
const CROWN_COLOR = '#ffe066';
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];

const ctx = Kit.screen();
const fx = Kit.effects();
const stop = Kit.feel.hitstop();
const lobby = Kit.lobby(PAINTERS);
const { FEEL, ease } = Kit.feel;

let mode = 'ready';     // ready | count | play | over
let painters = [];
let owner = [];         // The painter that owns each tile, row after row.
let before = [];        // The owner of each tile before its last paint, shown until the paint arrives.
let paintedAt = [];     // The world time at which the paint of each tile arrives.
let counts = [];        // How many tiles each painter owns.
let shown = [];         // The tiles of each painter as the score bar shows them (eased).
let stars = [];
let rings = [];
let starIn = 0;
let modeTime = 0;       // Seconds in this mode.
let timeLeft = 0;
let worldTime = 0;      // Seconds that the world moved: it stops in a hitstop.
let clock = 0;          // Seconds since the page opened.
let leader = NO_OWNER;
let leadSoundAt = -Infinity;
let tickAt = -Infinity; // The clock at the last second tick, for the bounce of the timer.
let tally = null;       // The count of the shares at the end of a round.
let countCue = 0;       // The next beat of the count-in that gets a count sound.
let warnCue = 0;        // The next beat that gets a tick of the last seconds.
let goQueued = false;   // The "go" sound is on the clock for the end of the count-in.
let endQueued = false;  // The end whistle is on the clock for the end of the round.

/** Return the tile number of (column, row). */
function tileAt(column, row) {
  return row * COLUMNS + column;
}

/** Return true when (column, row) is on the floor. */
function onFloor(column, row) {
  return column >= 0 && column < COLUMNS && row >= 0 && row < ROWS;
}

/** Return true when two directions are the same. */
function same(a, b) {
  return a.x === b.x && a.y === b.y;
}

/** Make painter `index`, a person when `human` is true. */
function makePainter(index, human) {
  const [column, row] = START_TILES[index];
  const painter = {
    index, human, column, row,
    dir: { x: 0, y: 0 },            // The move it makes now; (0, 0) when it stands on a tile.
    progress: 0,                    // Part of the move done, 0 to 1.
    painted: false,                 // True when the move painted its next tile.
    x: 0, y: 0,
    squash: Kit.feel.squash(),
    axis: 'x',                      // The axis of the last move, for the squash.
    wish: { x: 0, y: 0 },           // The last direction that the player pressed.
    turn: Kit.feel.buffer(FEEL.buffer),
    style: ROBOT_STYLES[index],
    goal: null,                     // A robot's goal: { column, row }.
    think: 0,
    splatAt: -Infinity,             // The clock at its last splat.
    run: 0,                         // New tiles in the run of new tiles that goes on now.
    runAt: -Infinity,               // The world time of the last new tile.
  };
  place(painter);
  Kit.feel.mark(painter);
  return painter;
}

/** Set the pixel position of `painter` from its tile, its move and its progress. */
function place(painter) {
  painter.x = (painter.column + 0.5 + painter.dir.x * painter.progress) * TILE;
  painter.y = (painter.row + 0.5 + painter.dir.y * painter.progress) * TILE;
}

/** Start a round: the count-in bar, then 45 seconds of paint. `humans[i]` is true when a person is painter i. */
function startRound(humans) {
  painters = Array.from({ length: PAINTERS }, (_, index) => makePainter(index, Boolean(humans[index])));
  owner = Array(TILE_COUNT).fill(NO_OWNER);
  before = Array(TILE_COUNT).fill(NO_OWNER);
  paintedAt = Array(TILE_COUNT).fill(0);
  counts = Array(PAINTERS).fill(0);
  shown = Array(PAINTERS).fill(0);
  stars = [];
  rings = [];
  starIn = FIRST_STAR_SECONDS;
  timeLeft = ROUND_SECONDS;
  leader = NO_OWNER;
  leadSoundAt = -Infinity;
  tally = null;
  fx.clear();
  mode = 'count';
  modeTime = 0;
  countCue = 1;
  warnCue = END_BEAT - LAST_SECONDS * BEATS_PER_SECOND;
  goQueued = false;
  endQueued = false;
  Kit.music.intensity(0);
  Kit.music.play('main', { fade: 0.1 });
  Kit.sound.play('count', { quantize: 1 });   // On the first beat of the count-in.
}

/**
 * Do one step of the count-in, on the song clock: one beat before each of
 * beats 1 and 2, its count sound goes on the clock; one beat before the
 * end of the bar, the "go" sound; painting starts on the next bar.
 */
function updateCount(dt) {
  modeTime += dt;
  const beat = Kit.music.beat;
  if (beat === null) return;
  if (countCue < COUNT_IN_BEATS - 1 && beat >= countCue - 1) {
    Kit.sound.play('count', { quantize: 1 });
    countCue += 1;
  }
  if (!goQueued && beat >= COUNT_IN_BEATS - 1) {
    goQueued = true;
    Kit.sound.play('go', { quantize: 1 });
  }
  if (beat >= COUNT_IN_BEATS) {
    mode = 'play';
    modeTime = 0;
    painters.forEach((painter) => {
      paintTile(painter.column, painter.row, painter.index, 0);
      painter.squash.hit(START_STRETCH);
    });
  }
}

/**
 * Give the tile at (column, row) to painter `index`; its paint arrives
 * `delay` seconds later. Return true when the tile changed color.
 */
function paintTile(column, row, index, delay) {
  if (!onFloor(column, row)) return false;
  const at = tileAt(column, row);
  if (owner[at] === index) return false;
  if (owner[at] !== NO_OWNER) counts[owner[at]] -= 1;
  before[at] = worldTime < paintedAt[at] ? before[at] : owner[at];
  owner[at] = index;
  paintedAt[at] = worldTime + delay;
  counts[index] += 1;
  return true;
}

/**
 * A painter got a star: paint a circle of tiles that spreads from it, with
 * a medium hitstop and a shake (an impact). No flash: on the cabinet a flash
 * is for the end of a round, and four painters take a star many times a round.
 */
function splat(painter, column, row) {
  const reach = Math.ceil(SPLAT_RADIUS);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const distance = Math.hypot(dx, dy);
      if (distance <= SPLAT_RADIUS) paintTile(column + dx, row + dy, painter.index, distance * SPLAT_RING_SECONDS);
    }
  }
  const x = FLOOR_X + (column + 0.5) * TILE;
  const y = FLOOR_Y + (row + 0.5) * TILE;
  stop.start(FEEL.hitstop.medium);
  fx.shake(SPLAT_SHAKE);
  fx.burst(x, y, COLORS[painter.index], 26, 120);
  fx.burst(x, y, '#ffffff', 8, 90);
  fx.pop('SPLAT!', x, y - 14, '#ffffff');
  rings.push({ x, y, color: COLORS[painter.index], age: 0 });
  painter.squash.hit(TURN_SQUASH * 1.5);
  painter.splatAt = clock;
  Kit.sound.play('splat', { pitch: PAINTER_PITCH[painter.index] });
}

/** The painter is half way into its next tile: paint it, and take a star that is there. */
function enterTile(painter) {
  const column = painter.column + painter.dir.x;
  const row = painter.row + painter.dir.y;
  painter.painted = true;
  const star = stars.find((s) => s.column === column && s.row === row);
  if (star) {
    stars = stars.filter((s) => s !== star);
    splat(painter, column, row);
  } else if (paintTile(column, row, painter.index, 0)) {
    // Not each tile: four painters make about 20 new tiles a second; every
    // second one, at the texture level, is a soft patter under the music.
    if (worldTime - painter.runAt > RUN_BREAK_SECONDS) painter.run = 0;
    if (painter.run % PAINT_SOUND_EVERY === 0) Kit.sound.play('paint', { pitch: PAINTER_PITCH[painter.index] });
    painter.run += 1;
    painter.runAt = worldTime;
  }
}

/** Return true when `painter` can move in `dir` from its tile. */
function canMove(painter, dir) {
  return (dir.x !== 0 || dir.y !== 0) && onFloor(painter.column + dir.x, painter.row + dir.y);
}

/** Read the stick buttons that went down in this step into the turn buffer of a person's painter. */
function readTurnPress(painter) {
  const input = Kit.inputs[painter.index];
  for (const [button, x, y] of STICK_BUTTONS) {
    if (input.pressed[button]) {
      painter.wish = { x, y };
      painter.turn.press();
    }
  }
}

/**
 * Return the stick of a person's painter as two directions: `across` the
 * move and `along` it ((0, 0) when not held). A painter that stands counts
 * as a move on x.
 */
function stickDirections(painter) {
  const input = Kit.inputs[painter.index];
  const onX = { x: input.x, y: 0 };
  const onY = { x: 0, y: input.y };
  return painter.dir.y !== 0 ? { across: onX, along: onY } : { across: onY, along: onX };
}

/**
 * Return the direction a person's painter takes at a tile, or null to stop.
 * In order: the stick across the move (a turn), a turn pressed a little
 * early (the buffer), the stick along the move. A painter that stands takes
 * the last press first, so that a tap moves it one tile.
 */
function humanChoice(painter) {
  const { across, along } = stickDirections(painter);
  const buffered = painter.turn.ready ? painter.wish : null;
  const standing = painter.dir.x === 0 && painter.dir.y === 0;
  const order = standing ? [buffered, along, across] : [across, buffered, along];
  const choice = order.find((dir) => dir && canMove(painter, dir));
  painter.turn.clear();
  return choice ? { x: choice.x, y: choice.y } : null;
}

/** Return true when `a` is the opposite of `b`. */
function opposite(a, b) {
  return (a.x !== 0 || a.y !== 0) && a.x === -b.x && a.y === -b.y;
}

/**
 * Change the move of a person's painter in the middle of a tile: back at
 * once when the stick or a press goes the other way, or a turn at the tile
 * just passed when the turn comes a little late.
 */
function steer(painter) {
  const { across, along } = stickDirections(painter);
  const back = opposite(along, painter.dir) || (painter.turn.ready && opposite(painter.wish, painter.dir));
  if (back) {
    // The tile it left becomes the next tile.
    painter.column += painter.dir.x;
    painter.row += painter.dir.y;
    painter.dir = { x: -painter.dir.x, y: -painter.dir.y };
    painter.progress = 1 - painter.progress;
    painter.painted = false;
    painter.turn.clear();
  } else if ((across.x !== 0 || across.y !== 0) && painter.progress < LATE_TURN && canMove(painter, across)) {
    turnTo(painter, across, painter.progress);
    painter.turn.clear();
  }
}

/** Return the cost for robot `painter` to go to tile (column, row), in its own style; lower is better. */
function robotCost(painter, column, row) {
  const dx = Math.abs(column - painter.column);
  const dy = Math.abs(row - painter.row);
  switch (painter.style) {
    case 'rows': return dx + 3 * dy + Kit.random(0, 2);
    case 'columns': return 3 * dx + dy + Kit.random(0, 2);
    case 'thief': {
      // It takes the leader's tiles, but not right behind the leader: no tailing.
      const target = leader !== NO_OWNER && leader !== painter.index ? painters[leader] : null;
      const steal = target && owner[tileAt(column, row)] === leader
        && Math.abs(target.column - column) + Math.abs(target.row - row) > THIEF_GAP;
      return dx + dy + Kit.random(0, 3) - (steal ? 5 : 0);
    }
    default: return 0.5 * (dx + dy) + Kit.random(0, 8);
  }
}

/** Choose a robot's goal: a star it has seen near it, else the best tile that is not its color. */
function robotGoal(painter) {
  const reach = painter.style === 'roamer' ? ROAMER_STAR_REACH : ROBOT_STAR_REACH;
  const star = stars.find((s) => s.age >= ROBOT_STAR_NOTICE
    && Math.abs(s.column - painter.column) + Math.abs(s.row - painter.row) <= reach);
  if (star) return { column: star.column, row: star.row };
  let best = Infinity;
  let goal = null;
  for (let at = 0; at < TILE_COUNT; at++) {
    if (owner[at] === painter.index) continue;
    const column = at % COLUMNS;
    const row = Math.floor(at / COLUMNS);
    if (column === painter.column && row === painter.row) continue;
    const cost = robotCost(painter, column, row);
    if (cost < best) { best = cost; goal = { column, row }; }
  }
  return goal;
}

/** Return the direction a robot takes at a tile, toward its goal, or null when it has none. */
function robotChoice(painter) {
  const goal = painter.goal;
  const reached = goal && goal.column === painter.column && goal.row === painter.row;
  const stale = goal && owner[tileAt(goal.column, goal.row)] === painter.index
    && !stars.some((s) => s.column === goal.column && s.row === goal.row);
  if (!goal || reached || stale || painter.think <= 0) {
    painter.goal = robotGoal(painter);
    painter.think = ROBOT_THINK_SECONDS;
  }
  if (!painter.goal) return null;
  const dx = Math.sign(painter.goal.column - painter.column);
  const dy = Math.sign(painter.goal.row - painter.row);
  const options = [];
  if (dx !== 0) options.push({ x: dx, y: 0 });
  if (dy !== 0) options.push({ x: 0, y: dy });
  // Of the moves toward the goal, take one onto a tile of another color, in the robot's order of axes.
  if (painter.style === 'columns') options.reverse();
  if (painter.style === 'roamer' && painter.dir.y !== 0) options.reverse();
  const fresh = options.find((dir) => owner[tileAt(painter.column + dir.x, painter.row + dir.y)] !== painter.index);
  return fresh || options[0] || null;
}

/** Move one painter for one step: tile to tile, with turns, stops and reversals. */
function updatePainter(painter, dt) {
  Kit.feel.mark(painter);
  painter.squash.update(dt);
  if (painter.human) readTurnPress(painter);
  else painter.think -= dt;
  const speed = HUMAN_TILES_PER_SECOND * (painter.human ? 1 : ROBOT_SPEED_FACTOR);
  const moving = painter.dir.x !== 0 || painter.dir.y !== 0;

  if (moving && painter.human) steer(painter);

  if (painter.dir.x !== 0 || painter.dir.y !== 0) {
    painter.progress += speed * dt;
    if (!painter.painted && painter.progress >= PAINT_POINT) enterTile(painter);
    if (painter.progress >= 1) arrive(painter, painter.progress - 1);
  } else {
    const next = painter.human ? humanChoice(painter) : robotChoice(painter);
    if (next) {
      turnTo(painter, next, 0);
      painter.squash.hit(START_STRETCH);
    }
  }
  painter.turn.update(dt);
  place(painter);
}

/** Start a move of `painter` in `dir` from its tile, `progress` of the way done. */
function turnTo(painter, dir, progress) {
  const turned = (painter.dir.x !== 0 || painter.dir.y !== 0) && !same(dir, painter.dir);
  painter.dir = { x: dir.x, y: dir.y };
  painter.progress = progress;
  painter.painted = false;
  painter.axis = dir.x !== 0 ? 'x' : 'y';
  if (turned) painter.squash.hit(TURN_SQUASH);
}

/** The painter is at the center of its next tile: choose the next move, or stop. */
function arrive(painter, extra) {
  painter.column += painter.dir.x;
  painter.row += painter.dir.y;
  const next = painter.human ? humanChoice(painter) : robotChoice(painter);
  if (next) {
    turnTo(painter, next, extra);
    if (!painter.painted && painter.progress >= PAINT_POINT) enterTile(painter);
  } else {
    painter.dir = { x: 0, y: 0 };
    painter.progress = 0;
    painter.squash.hit(STOP_SQUASH);
  }
}

/** Put a new star on a free tile away from the painters. */
function addStar() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const column = Math.floor(Kit.random(1, COLUMNS - 1));
    const row = Math.floor(Kit.random(1, ROWS - 1));
    const near = painters.some((p) => Math.abs(p.column - column) + Math.abs(p.row - row) < STAR_CLEAR_TILES);
    const taken = stars.some((s) => s.column === column && s.row === row);
    if (near || taken) continue;
    stars.push({ column, row, age: 0 });
    Kit.sound.play('star');
    return;
  }
}

/** Find the painter that leads by a clear margin; play the lead sound when the leader changes. */
function updateLeader() {
  let best = 0;
  for (let i = 1; i < PAINTERS; i++) if (counts[i] > counts[best]) best = i;
  const clear = counts.every((count, i) => i === best || count < counts[best]);
  if (!clear || best === leader) return;
  if (leader !== NO_OWNER && counts[best] < counts[leader] + LEAD_MARGIN) return;
  leader = best;
  const painter = painters[best];
  const elapsed = ROUND_SECONDS - timeLeft;
  // A splat that gives the lead says it already; the crown moves in silence.
  const splatted = clock - painter.splatAt < LEAD_SOUND_SECONDS;
  if (elapsed < LEAD_QUIET_SECONDS || splatted || clock - leadSoundAt < LEAD_SOUND_SECONDS) return;
  leadSoundAt = clock;
  fx.pop('LEAD!', FLOOR_X + painter.x, FLOOR_Y + painter.y - 16, COLORS[best]);
  Kit.sound.play('lead', { pitch: PAINTER_PITCH[best] });
}

/**
 * Do one step of a round. The clock is the beat of the main song, so it runs
 * on in a hitstop, as the music does. Each tick of the last seconds, and the
 * end whistle, go on the clock one beat before their second.
 */
function updatePlay(dt) {
  modeTime += dt;
  const beat = Kit.music.beat;
  const secondBefore = Math.ceil(timeLeft);
  if (beat !== null) timeLeft = Math.min(ROUND_SECONDS, (END_BEAT - beat) / BEATS_PER_SECOND);
  if (beat !== null && warnCue < END_BEAT && beat >= warnCue - 1) {
    const secondsLeft = (END_BEAT - warnCue) / BEATS_PER_SECOND;
    Kit.sound.play('warn', { quantize: BEATS_PER_SECOND, pitch: secondsLeft <= ALARM_SECONDS ? 5 : 0 });
    warnCue += BEATS_PER_SECOND;
  }
  if (beat !== null && !endQueued && beat >= END_BEAT - 1) {
    endQueued = true;
    Kit.sound.play('end', { quantize: BEATS_PER_SECOND });
  }
  const second = Math.ceil(timeLeft);
  if (second !== secondBefore && second <= LAST_SECONDS && second > 0) {
    if (second === LAST_SECONDS) Kit.music.intensity(1);
    tickAt = clock;
  }
  if (timeLeft <= 0) {
    endRound();
    return;
  }
  if (stop.update(dt)) return;
  worldTime += dt;
  stars.forEach((star) => { star.age += dt; });
  starIn -= dt;
  if (starIn <= 0 && stars.length < STAR_LIMIT) {
    addStar();
    starIn = STAR_SECONDS;
  }
  painters.forEach((painter) => updatePainter(painter, dt));
  updateLeader();
}

/** The time is over: stop the world and the music, and get ready to count the shares. */
function endRound() {
  timeLeft = 0;
  mode = 'over';
  modeTime = 0;
  Kit.music.stop(0.15);
  if (!endQueued) Kit.sound.play('end');   // The whistle is on the clock already, unless the page was too slow.
  fx.shake(2);
  fx.flash('#ffffff', FEEL.flash.seconds);
  const best = Math.max(...counts);
  const winners = painters.filter((p) => counts[p.index] === best);
  tally = {
    best: (best / TILE_COUNT) * 100,
    winners,
    percent: 0,         // The share that the count shows now.
    ticks: 0,
    hitAt: null,        // The mode time of the winner's hit.
    jingle: false,
  };
}

/** Return the jingle for the end of a round: a person won, robots won, or a draw. */
function endJingle() {
  if (tally.winners.length > 1) return 'draw';
  return tally.winners[0].human || painters.every((p) => !p.human) ? 'win' : 'lose';
}

/** Do one step of the end: count the shares up with rising ticks, then the winner's hit and the jingle. */
function updateOver(dt) {
  modeTime += dt;
  if (tally.hitAt === null && modeTime > END_HOLD_SECONDS) {
    tally.percent = Math.min(tally.best, (modeTime - END_HOLD_SECONDS) * TALLY_PERCENT_PER_SECOND);
    const ticks = Math.floor(tally.percent / TALLY_STEP_PERCENT);
    if (ticks > tally.ticks && tally.percent < tally.best) {
      tally.ticks = ticks;
      Kit.sound.play('tally', { pitch: SCALE[Math.min(ticks - 1, SCALE.length - 1)] });
    }
    if (tally.percent >= tally.best) winnerHit();
  }
  if (tally.hitAt !== null && !tally.jingle && modeTime - tally.hitAt > JINGLE_DELAY_SECONDS) {
    tally.jingle = true;
    Kit.music.play(endJingle(), { fade: 0 });
  }
  if (tally.hitAt === null) return;
  const since = modeTime - tally.hitAt;
  const pressed = Kit.inputs.some((input) => input.mainPressed);
  if (Kit.attract ? since > ATTRACT_RESTART_SECONDS : (pressed && since > OVER_LOCK_SECONDS) || since > OVER_IDLE_SECONDS) {
    toReady(dt);
  }
}

/** The count reached the winner's share: a hit, a flash and paint for the winner. */
function winnerHit() {
  tally.hitAt = modeTime;
  const color = tally.winners.length > 1 ? '#ffffff' : COLORS[tally.winners[0].index];
  Kit.sound.play('crown');
  fx.flash(color, FEEL.flash.seconds);
  fx.shake(3);
  tally.winners.forEach((p) => fx.burst(columnX(p.index), barTop(tally.best), COLORS[p.index], 30, 130));
}

/** Go back to the ready screen. The press that did it also joins that player. */
function toReady(dt) {
  lobby.reset();
  mode = 'ready';
  modeTime = 0;
  if (Kit.attract) {
    startRound([false, false, false, false]);
    return;
  }
  Kit.music.play('lobby', { fade: 0.3 });
  lobby.update(dt);
}

/** Do one step of the game. */
function update(dt) {
  clock += dt;
  fx.update(dt);
  rings.forEach((ring) => { ring.age += dt; });
  rings = rings.filter((ring) => ring.age < RING_SECONDS);
  const blend = 1 - Math.exp(-dt / BAR_EASE_SECONDS);
  shown = shown.map((value, i) => value + (counts[i] - value) * blend);
  if (mode === 'ready') {
    if (lobby.update(dt)) startRound(lobby.joined);
  } else if (mode === 'count') {
    updateCount(dt);
  } else if (mode === 'play') {
    updatePlay(dt);
  } else {
    stop.update(dt);    // Let a hitstop of the last step run out.
    updateOver(dt);
  }
}

// ------------------------------------------------------------- drawing

/** Draw a filled ellipse with sharp pixel edges, centered on (x, y). */
function ellipse(x, y, rx, ry, color) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  const rows = Math.round(ry);
  ctx.fillStyle = color;
  for (let dy = -rows; dy <= rows; dy++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)));
    ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
}

/** Draw one tile: the old color until the paint arrives, then the new color that pops in. */
function drawTile(column, row) {
  const at = tileAt(column, row);
  const x = FLOOR_X + column * TILE;
  const y = FLOOR_Y + row * TILE;
  const checker = (row + column) % 2;
  const age = worldTime - paintedAt[at];
  if (age >= TILE_POP_SECONDS) {
    drawPaint(x, y, owner[at], checker, 1);
    return;
  }
  drawPaint(x, y, before[at], checker, 1);
  if (age >= 0) drawPaint(x, y, owner[at], checker, ease.outBack(age / TILE_POP_SECONDS));
}

/** Draw the paint of `tileOwner` on the tile at (x, y), at `size` (0 to a little over 1) of the tile. */
function drawPaint(x, y, tileOwner, checker, size) {
  if (tileOwner === NO_OWNER) {
    ctx.fillStyle = EMPTY_COLORS[checker];
    ctx.fillRect(x, y, TILE, TILE);
    return;
  }
  const edge = Math.round((TILE * size) / 2);
  const cx = x + TILE / 2;
  const cy = y + TILE / 2;
  ctx.fillStyle = FLOOR_COLORS[tileOwner];
  ctx.fillRect(cx - edge, cy - edge, edge * 2, edge * 2);
  ctx.fillStyle = COLORS[tileOwner];
  ctx.fillRect(cx - edge + 1, cy - edge + 1, edge * 2 - 2, edge * 2 - 2);
}

/** Draw the floor: each tile in the color of its owner. */
function drawFloor() {
  ctx.fillStyle = INK;
  ctx.fillRect(-8, -8, Kit.WIDTH + 16, Kit.HEIGHT + 16);
  ctx.fillStyle = '#3a3350';
  ctx.fillRect(FLOOR_X - 2, FLOOR_Y - 2, COLUMNS * TILE + 4, ROWS * TILE + 4);
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      if (mode === 'ready') drawPaint(FLOOR_X + column * TILE, FLOOR_Y + row * TILE, NO_OWNER, (row + column) % 2, 1);
      else drawTile(column, row);
    }
  }
}

/** Draw the stars, the rings of the splats, and the painters. */
function drawPainters(alpha) {
  stars.forEach((star) => {
    const grow = ease.outBack(Math.min(1, star.age / 0.25));
    const twinkle = Math.floor(clock * 6) % 2;
    const x = FLOOR_X + (star.column + 0.5) * TILE;
    const y = FLOOR_Y + (star.row + 0.5) * TILE;
    Kit.disc(ctx, x, y, Math.round((6 + twinkle) * grow), INK);
    Kit.disc(ctx, x, y, Math.round((4 + twinkle) * grow), '#ffffff');
    if (grow > 0.9) Kit.text(ctx, '*', x, y - 3, { color: INK, align: 'center' });
  });
  rings.forEach((ring) => {
    const t = ring.age / RING_SECONDS;
    ctx.strokeStyle = ring.color;
    ctx.globalAlpha = 1 - t;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 4 + ease.outCubic(t) * SPLAT_RADIUS * TILE * 1.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  });
  painters.forEach((painter) => {
    const x = FLOOR_X + Kit.feel.drawX(painter, alpha);
    const y = FLOOR_Y + Kit.feel.drawY(painter, alpha);
    // The squash is along the axis of the move: x and y swap for a move on x.
    const along = painter.axis === 'x' ? painter.squash.y : painter.squash.x;
    const across = painter.axis === 'x' ? painter.squash.x : painter.squash.y;
    const sx = painter.axis === 'x' ? along : across;
    const sy = painter.axis === 'x' ? across : along;
    ellipse(x, y, (PAINTER_RADIUS + 1) * sx, (PAINTER_RADIUS + 1) * sy, painter.human ? '#ffffff' : INK);
    ellipse(x, y, (PAINTER_RADIUS - 1) * sx, (PAINTER_RADIUS - 1) * sy, COLORS[painter.index]);
    // The eyes look where the painter goes.
    const lookX = Math.round(x) + painter.dir.x;
    const lookY = Math.round(y) + painter.dir.y;
    ctx.fillStyle = INK;
    ctx.fillRect(lookX - 2, lookY - 1, 1, 2);
    ctx.fillRect(lookX + 1, lookY - 1, 1, 2);
    if (painter.index === leader && mode === 'play') {
      drawCrown(Math.round(x) - 2, Math.round(y - PAINTER_RADIUS * sy) - 5, 1, CROWN_COLOR);
    }
    const labelOn = mode === 'count' || (mode === 'play' && ROUND_SECONDS - timeLeft < LABEL_SECONDS);
    if (painter.human && labelOn) {
      Kit.text(ctx, `P${painter.index + 1}`, x, y - 17, { color: '#ffffff', align: 'center', shadow: '#000' });
    }
  });
}

/** Draw the crown of a leader at (x, y), `scale` pixels for each of its pixels, with a dark shadow. */
function drawCrown(x, y, scale, color) {
  Kit.sprite(ctx, CROWN, { '#': INK }, x, y + scale, scale);
  Kit.sprite(ctx, CROWN, { '#': color }, x, y, scale);
}

/** Draw the bar that shows the part of the floor each color has, and the clock. */
function drawHud() {
  const BAR_X = FLOOR_X;
  const BAR_WIDTH = 236;
  const BAR_Y = 9;
  const BAR_HEIGHT = 10;
  ctx.fillStyle = '#3a3350';
  ctx.fillRect(BAR_X - 1, BAR_Y - 1, BAR_WIDTH + 2, BAR_HEIGHT + 2);
  ctx.fillStyle = '#262133';
  ctx.fillRect(BAR_X, BAR_Y, BAR_WIDTH, BAR_HEIGHT);
  let sum = 0;
  shown.forEach((value, index) => {
    const left = BAR_X + Math.round((sum / TILE_COUNT) * BAR_WIDTH);
    sum += value;
    const right = BAR_X + Math.round((sum / TILE_COUNT) * BAR_WIDTH);
    ctx.fillStyle = COLORS[index];
    ctx.fillRect(left, BAR_Y, right - left, BAR_HEIGHT);
    if (index === leader && mode === 'play' && right - left >= CROWN[0].length) {
      Kit.sprite(ctx, CROWN, { '#': INK }, Math.round((left + right) / 2) - 2, BAR_Y + 3);
    }
  });
  const seconds = mode === 'count' ? ROUND_SECONDS : Math.max(0, Math.ceil(timeLeft));
  const last = seconds <= LAST_SECONDS && mode === 'play';
  const bounce = last ? Math.round(2 * Math.max(0, 1 - (clock - tickAt) / TICK_BOUNCE_SECONDS)) : 0;
  Kit.text(ctx, seconds, FLOOR_X + COLUMNS * TILE, 7 - bounce,
    { color: last || seconds === 0 ? '#ff5a5a' : '#fff', scale: 2, align: 'right', shadow: '#000' });
}

/** Draw a large word in the middle of the floor that pops in over `seconds` from `age`. */
function drawBigWord(word, age, color) {
  const scale = age < 0.08 ? 5 : 4;
  Kit.text(ctx, word, Kit.WIDTH / 2, FLOOR_Y + (ROWS * TILE) / 2 - (7 * scale) / 2, { color, scale, align: 'center', shadow: '#000' });
}

/** Draw the count-in: 3, 2, 1 on the beats of the song. */
function drawCount() {
  const position = Kit.music.beat;
  if (position === null || position < 0) return;
  const beat = Math.floor(position);
  if (beat >= COUNT_IN_BEATS - 1) return;
  drawBigWord(String(COUNT_IN_BEATS - 1 - beat), (position - beat) / BEATS_PER_SECOND, '#ffffff');
}

/** Draw the ready screen: the name, how to play, and the lobby. */
function drawReady() {
  ctx.fillStyle = 'rgb(21 18 31 / 80%)';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  const title = 'PAINT PANIC';
  const left = Kit.WIDTH / 2 - Kit.textWidth(title, 3) / 2;
  [...title].forEach((char, index) => {
    const bob = Math.round(Math.sin(clock * 3 + index * 0.6) * 2);
    Kit.text(ctx, char, left + index * 18, 14 + bob, { color: COLORS[index % COLORS.length], scale: 3, shadow: '#000' });
  });
  Kit.controlRow(ctx, 47, [{ stick: 'all', text: 'MOVE', color: '#f0e8ff' }]);
  const lines = [`PAINT THE MOST FLOOR IN ${ROUND_SECONDS} SECONDS`, 'GET A WHITE STAR FOR A BIG SPLAT', 'ROBOTS TAKE THE COLORS WITH NO PLAYER'];
  lines.forEach((line, index) => {
    Kit.text(ctx, line, Kit.WIDTH / 2, 81 + index * 11, { color: '#f0e8ff', align: 'center', shadow: '#000' });
  });
  Kit.drawLobby(ctx, lobby, 115);
}

// The layout of the end screen.
const COLUMN_LEFT = 52;
const COLUMN_STEP = 72;
const SHARE_BAR_BOTTOM = 128;
const SHARE_BAR_WIDTH = 22;
const SHARE_PIXELS_PER_PERCENT = 1.25;
const SHARE_BAR_MAX = 64;

/** Return the x of the center of the end screen's column of painter `index`. */
function columnX(index) {
  return COLUMN_LEFT + index * COLUMN_STEP;
}

/** Return the y of the top of an end-screen bar that shows `percent`. */
function barTop(percent) {
  return SHARE_BAR_BOTTOM - Math.min(SHARE_BAR_MAX, Math.round(percent * SHARE_PIXELS_PER_PERCENT));
}

/** Draw the end of a round: "TIME!", the count of the shares, then the winner. */
function drawOver() {
  ctx.fillStyle = 'rgb(21 18 31 / 88%)';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  const name = (painter) => (painter.human ? `P${painter.index + 1}` : 'ROBOT');
  const hit = tally.hitAt !== null;
  if (modeTime < END_HOLD_SECONDS) {
    drawBigWord('TIME!', modeTime, '#ff5a5a');
    return;
  }
  if (!hit) {
    Kit.text(ctx, 'TIME!', Kit.WIDTH / 2, 6, { color: '#ff5a5a', scale: 3, align: 'center', shadow: '#000' });
  } else {
    const first = tally.winners[0];
    const winner = first.human ? name(first) : COLOR_NAMES[first.index];
    const line = tally.winners.length > 1 ? 'DRAW!' : `${winner} WINS!`;
    const color = tally.winners.length > 1 ? '#ffffff' : COLORS[tally.winners[0].index];
    const age = modeTime - tally.hitAt;
    Kit.text(ctx, line, Kit.WIDTH / 2, age < 0.08 ? 4 : 6, { color, scale: 3, align: 'center', shadow: '#000' });
  }
  painters.forEach((painter) => {
    const x = columnX(painter.index);
    const share = (counts[painter.index] / TILE_COUNT) * 100;
    const percent = Math.min(share, tally.percent);
    const top = barTop(percent);
    const won = hit && tally.winners.includes(painter);
    if (won && Math.floor(clock * 4) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - SHARE_BAR_WIDTH / 2 - 1, top - 1, SHARE_BAR_WIDTH + 2, SHARE_BAR_BOTTOM - top + 1);
    }
    ctx.fillStyle = FLOOR_COLORS[painter.index];
    ctx.fillRect(x - SHARE_BAR_WIDTH / 2, top, SHARE_BAR_WIDTH, SHARE_BAR_BOTTOM - top);
    ctx.fillStyle = COLORS[painter.index];
    ctx.fillRect(x - SHARE_BAR_WIDTH / 2 + 1, top + 1, SHARE_BAR_WIDTH - 2, SHARE_BAR_BOTTOM - top - 1);
    Kit.text(ctx, `${Math.round(percent)}%`, x, top - 17, { color: COLORS[painter.index], scale: 2, align: 'center', shadow: '#000' });
    if (won) drawCrown(x - 5, top - 25, 2, CROWN_COLOR);
    Kit.text(ctx, name(painter), x, SHARE_BAR_BOTTOM + 4, { color: COLORS[painter.index], align: 'center', shadow: '#000' });
  });
  if (hit && !Kit.attract && modeTime - tally.hitAt > OVER_LOCK_SECONDS && Math.floor(clock * 2.5) % 2 === 0) {
    Kit.control(ctx, Kit.WIDTH / 2, 148, { buttons: [Kit.BUTTON.main], text: 'PLAY AGAIN', align: 'center' });
  }
}

/** Draw one frame; `alpha` is how far the time is between two steps (1 when a tool draws after a step). */
function draw(alpha = 1) {
  ctx.save();
  ctx.translate(...fx.offset());
  drawFloor();
  if (mode !== 'ready') drawPainters(alpha);
  if (mode === 'count') drawCount();
  if (mode === 'play' && modeTime < GO_SHOW_SECONDS) drawBigWord('GO!', modeTime, '#ffe066');
  fx.draw(ctx);
  ctx.restore();
  if (mode === 'ready') drawReady();
  else drawHud();
  if (mode === 'over') drawOver();
}

if (Kit.attract) startRound([false, false, false, false]);
else Kit.music.play('lobby');
Kit.run(update, draw);
