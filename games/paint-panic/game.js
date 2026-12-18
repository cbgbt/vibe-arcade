// Paint Panic: four painters run on a floor of tiles and each tile gets the
// color of the last painter on it. After 45 seconds, the color with the most
// tiles wins. A white star makes a big splat of paint. One to four players;
// robots are the painters that no player has. The menu shows a video of this
// game as its demo (demo.webm), thus the game has no attract mode.

const ROUND_SECONDS = 45;
const LAST_SECONDS = 10;            // The clock is red and ticks in this part.
const OVER_LOCK_SECONDS = 1.5;
const OVER_IDLE_SECONDS = 30;
const TILE = 12;                    // The size of one tile in game pixels.
const COLUMNS = 24;
const ROWS = 12;
const FLOOR_X = (Kit.WIDTH - COLUMNS * TILE) / 2;
const FLOOR_Y = 30;
const PAINTERS = 4;
const PAINTER_RADIUS = 5;
const PAINTER_SPEED = 78;           // Game pixels per second.
const ROBOT_SPEED_FACTOR = 0.82;
const ROBOT_THINK_SECONDS = 1.2;
const ROBOT_STAR_REACH = 70;        // A robot goes for a star that is this near.
const STAR_SECONDS = 5;             // Time between two stars.
const STAR_LIMIT = 2;               // Most stars on the floor at one time.
const STAR_TOUCH = 9;
const SPLAT_RADIUS = 3.2;           // In tiles.
const LABEL_SECONDS = 4;            // How long the "P1" labels show at the start.
const NO_OWNER = -1;
const COLORS = [1, 2, 3, 4].map(Kit.playerColor);
const FLOOR_COLORS = ['#2f6fae', '#b08e22', '#b3306e', '#2f9a6c'];
const START_TILES = [[2, 2], [COLUMNS - 3, ROWS - 3], [COLUMNS - 3, 2], [2, ROWS - 3]];

const ctx = Kit.screen();
const fx = Kit.effects();
const lobby = Kit.lobby(PAINTERS);

let mode = 'ready';     // ready | play | over
let painters = [];
let owner = [];         // The painter that owns each tile, row after row.
let counts = [];        // How many tiles each painter owns.
let stars = [];
let starIn = 0;
let timeLeft = 0;
let overFor = 0;
let clock = 0;

/** Start a round. `humans[i]` is true when a person is painter i. */
function startRound(humans) {
  painters = START_TILES.map(([column, row], index) => ({
    index, human: Boolean(humans[index]),
    x: (column + 0.5) * TILE, y: (row + 0.5) * TILE, aimX: 0, aimY: 0, think: 0,
  }));
  owner = Array(COLUMNS * ROWS).fill(NO_OWNER);
  counts = Array(PAINTERS).fill(0);
  stars = [];
  starIn = STAR_SECONDS / 2;
  timeLeft = ROUND_SECONDS;
  fx.clear();
  mode = 'play';
  Kit.tune([392, 494, 587, 784]);
}

/** Give the tile at (column, row) to `painter`, if it is on the floor. */
function paintTile(column, row, painter) {
  if (column < 0 || column >= COLUMNS || row < 0 || row >= ROWS) return;
  const at = row * COLUMNS + column;
  const before = owner[at];
  if (before === painter.index) return;
  if (before !== NO_OWNER) counts[before] -= 1;
  owner[at] = painter.index;
  counts[painter.index] += 1;
}

/** A painter got a star: paint a circle of tiles around it. */
function splat(painter) {
  const column = Math.floor(painter.x / TILE);
  const row = Math.floor(painter.y / TILE);
  const reach = Math.ceil(SPLAT_RADIUS);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (Math.hypot(dx, dy) <= SPLAT_RADIUS) paintTile(column + dx, row + dy, painter);
    }
  }
  fx.burst(FLOOR_X + painter.x, FLOOR_Y + painter.y, COLORS[painter.index], 26, 120);
  fx.shake(2);
  fx.pop('SPLAT!', FLOOR_X + painter.x, FLOOR_Y + painter.y - 12, '#ffffff');
  Kit.noise(0.3);
  Kit.tone(200, 0.3, { to: 800, type: 'triangle' });
}

/** Choose where a robot goes next: a near star, or the nearest tile that is not its own. */
function robotAim(painter) {
  const star = stars.find((s) => Math.hypot(s.x - painter.x, s.y - painter.y) < ROBOT_STAR_REACH);
  if (star) { painter.aimX = star.x; painter.aimY = star.y; return; }
  let best = Infinity;
  owner.forEach((tileOwner, at) => {
    if (tileOwner === painter.index) return;
    const x = (at % COLUMNS + 0.5) * TILE;
    const y = (Math.floor(at / COLUMNS) + 0.5) * TILE;
    // Some chance in the choice, so that the robots do not all go the same way.
    const cost = Math.hypot(x - painter.x, y - painter.y) + Kit.random(0, 40);
    if (cost < best) { best = cost; painter.aimX = x; painter.aimY = y; }
  });
}

/** Move one painter for one step and paint the tile below it. */
function updatePainter(painter, dt) {
  let dx;
  let dy;
  let speed = PAINTER_SPEED;
  if (painter.human) {
    dx = Kit.inputs[painter.index].x;
    dy = Kit.inputs[painter.index].y;
  } else {
    painter.think -= dt;
    const arrived = Math.hypot(painter.aimX - painter.x, painter.aimY - painter.y) < 2;
    if (painter.think <= 0 || arrived) { robotAim(painter); painter.think = ROBOT_THINK_SECONDS; }
    dx = painter.aimX - painter.x;
    dy = painter.aimY - painter.y;
    speed *= ROBOT_SPEED_FACTOR;
  }
  const length = Math.hypot(dx, dy);
  if (length > 0) {
    painter.x = Math.max(PAINTER_RADIUS, Math.min(COLUMNS * TILE - PAINTER_RADIUS, painter.x + (dx / length) * speed * dt));
    painter.y = Math.max(PAINTER_RADIUS, Math.min(ROWS * TILE - PAINTER_RADIUS, painter.y + (dy / length) * speed * dt));
  }
  paintTile(Math.floor(painter.x / TILE), Math.floor(painter.y / TILE), painter);
  const got = stars.find((star) => Math.hypot(star.x - painter.x, star.y - painter.y) < STAR_TOUCH);
  if (got) {
    stars = stars.filter((star) => star !== got);
    splat(painter);
  }
}

/** Do one step of a round. */
function updatePlay(dt) {
  const before = Math.ceil(timeLeft);
  timeLeft -= dt;
  if (timeLeft <= LAST_SECONDS && Math.ceil(timeLeft) !== before && timeLeft > 0) Kit.tone(880, 0.05);
  starIn -= dt;
  if (starIn <= 0 && stars.length < STAR_LIMIT) {
    stars.push({ x: (Math.floor(Kit.random(1, COLUMNS - 1)) + 0.5) * TILE, y: (Math.floor(Kit.random(1, ROWS - 1)) + 0.5) * TILE });
    starIn = STAR_SECONDS;
    Kit.tone(1200, 0.08, { to: 1600, volume: 0.05 });
  }
  painters.forEach((painter) => updatePainter(painter, dt));
  if (timeLeft <= 0) {
    mode = 'over';
    overFor = 0;
    Kit.tune([523, 659, 784, 1047, 784, 1047], 0.1);
  }
}

/** Do one step of the game. */
function update(dt) {
  clock += dt;
  fx.update(dt);
  if (mode === 'ready') {
    if (lobby.update(dt)) startRound(lobby.joined);
  } else if (mode === 'play') {
    updatePlay(dt);
  } else {
    overFor += dt;
    const pressed = Kit.inputs.some((input) => input.mainPressed);
    if ((pressed && overFor > OVER_LOCK_SECONDS) || overFor > OVER_IDLE_SECONDS) {
      lobby.reset();
      mode = 'ready';
    }
  }
}

/** Draw the floor: each tile in the color of its owner. */
function drawFloor() {
  ctx.fillStyle = '#15121f';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  ctx.fillStyle = '#3a3350';
  ctx.fillRect(FLOOR_X - 2, FLOOR_Y - 2, COLUMNS * TILE + 4, ROWS * TILE + 4);
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const tileOwner = mode === 'ready' ? NO_OWNER : owner[row * COLUMNS + column];
      const x = FLOOR_X + column * TILE;
      const y = FLOOR_Y + row * TILE;
      if (tileOwner === NO_OWNER) {
        ctx.fillStyle = (row + column) % 2 === 0 ? '#262133' : '#2c2640';
        ctx.fillRect(x, y, TILE, TILE);
      } else {
        ctx.fillStyle = FLOOR_COLORS[tileOwner];
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = COLORS[tileOwner];
        ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      }
    }
  }
}

/** Draw the stars and the painters. */
function drawPainters() {
  stars.forEach((star) => {
    const size = Math.floor(clock * 6) % 2;
    Kit.disc(ctx, FLOOR_X + star.x, FLOOR_Y + star.y, 6 + size, '#15121f');
    Kit.disc(ctx, FLOOR_X + star.x, FLOOR_Y + star.y, 4 + size, '#ffffff');
    Kit.text(ctx, '*', FLOOR_X + star.x, FLOOR_Y + star.y - 3, { color: '#15121f', align: 'center' });
  });
  painters.forEach((painter) => {
    const x = FLOOR_X + painter.x;
    const y = FLOOR_Y + painter.y;
    Kit.disc(ctx, x, y, PAINTER_RADIUS + 1, painter.human ? '#ffffff' : '#15121f');
    Kit.disc(ctx, x, y, PAINTER_RADIUS - 1, COLORS[painter.index]);
    ctx.fillStyle = '#15121f';
    ctx.fillRect(Math.round(x) - 2, Math.round(y) - 1, 1, 2);
    ctx.fillRect(Math.round(x) + 1, Math.round(y) - 1, 1, 2);
    if (painter.human && ROUND_SECONDS - timeLeft < LABEL_SECONDS && mode === 'play') {
      Kit.text(ctx, `P${painter.index + 1}`, x, y - 16, { color: '#ffffff', align: 'center', shadow: '#000' });
    }
  });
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
  let x = BAR_X;
  counts.forEach((count, index) => {
    const width = Math.round((count / (COLUMNS * ROWS)) * BAR_WIDTH);
    ctx.fillStyle = COLORS[index];
    ctx.fillRect(x, BAR_Y, width, BAR_HEIGHT);
    x += width;
  });
  const seconds = Math.max(0, Math.ceil(timeLeft));
  Kit.text(ctx, seconds, FLOOR_X + COLUMNS * TILE, 7,
    { color: seconds <= LAST_SECONDS ? '#ff5a5a' : '#fff', scale: 2, align: 'right', shadow: '#000' });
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

/** Draw the end of a round: the winner, and the part of the floor of each painter. */
function drawOver() {
  ctx.fillStyle = 'rgb(21 18 31 / 75%)';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  const best = Math.max(...counts);
  const winners = painters.filter((painter) => counts[painter.index] === best);
  const name = (painter) => (painter.human ? `P${painter.index + 1}` : 'ROBOT');
  const line = winners.length > 1 ? 'DRAW!' : `${name(winners[0])} WINS!`;
  Kit.text(ctx, line, Kit.WIDTH / 2, 30, { color: COLORS[winners[0].index], scale: 4, align: 'center', shadow: '#000' });
  painters.forEach((painter) => {
    const x = 52 + painter.index * 72;
    const percent = Math.round((counts[painter.index] / (COLUMNS * ROWS)) * 100);
    Kit.text(ctx, name(painter), x, 80, { color: COLORS[painter.index], align: 'center', shadow: '#000' });
    Kit.text(ctx, `${percent}%`, x, 92, { color: COLORS[painter.index], scale: 2, align: 'center', shadow: '#000' });
  });
  if (overFor > OVER_LOCK_SECONDS && Math.floor(clock * 2.5) % 2 === 0) {
    Kit.control(ctx, Kit.WIDTH / 2, 120, { buttons: [Kit.BUTTON.main], text: 'PLAY AGAIN', align: 'center' });
  }
}

/** Draw one frame. */
function draw() {
  ctx.save();
  ctx.translate(...fx.offset());
  drawFloor();
  if (mode !== 'ready') drawPainters();
  fx.draw(ctx);
  ctx.restore();
  if (mode === 'ready') drawReady();
  else drawHud();
  if (mode === 'over') drawOver();
}

Kit.run(update, draw);
