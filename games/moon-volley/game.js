// Moon Volley: volleyball on the moon, where the ball falls slowly. Each side
// has one player. When the ball lands on a side, the other side gets a point;
// the first side with 5 points wins. With one player, a robot plays the other
// side. As a demo, two robots play each other.

const WIN_POINTS = 5;
const GROUND_Y = 150;
const NET_X = Kit.WIDTH / 2;
const NET_TOP = 102;
const NET_HALF_WIDTH = 2;
const PLAYER_RADIUS = 16;
const PLAYER_SPEED = 125;           // Game pixels per second.
const PLAYER_JUMP = 165;
const PLAYER_GRAVITY = 330;
const BALL_RADIUS = 7;
const BALL_GRAVITY = 150;
const BALL_MAX_SPEED = 230;
const HIT_MIN_SPEED = 135;          // A hit sends the ball away at this speed or more.
const STRAIGHT_UP_SPEED = 10;       // Below this sideways speed, a hit adds a push to the net.
const BOUNCE = 0.85;                // Part of the speed the ball keeps on the net and walls.
const SERVE_HEIGHT = 70;            // The serve starts this far above the server.
const SERVE_HOLD_SECONDS = 0.9;
const POINT_PAUSE_SECONDS = 1.3;
const OVER_LOCK_SECONDS = 1.5;
const OVER_IDLE_SECONDS = 30;
const DEMO_OVER_SECONDS = 3;
const ROBOT_ERROR = 19;             // A robot misjudges the ball by up to this many pixels.
const ROBOT_SPEED_FACTOR = 0.9;
const ROBOT_JUMP_CHANCE = 0.5;
const SIDE_COLORS = [Kit.playerColor(1), Kit.playerColor(2)];
const SIDE_DARK = ['#1f5fa6', '#b3861a'];
const HOME_X = [80, 240];
const EARTH_X = 293;
const EARTH_Y = 62;

const ctx = Kit.screen();
const fx = Kit.effects();
const lobby = Kit.lobby(2);
const stars = Array.from({ length: 60 }, () => (
  { x: Math.floor(Kit.random(0, Kit.WIDTH)), y: Math.floor(Kit.random(0, 120)), phase: Kit.random(0, 6) }));
const craters = [[30, 160, 9], [118, 170, 6], [204, 162, 10], [282, 171, 7], [70, 174, 4], [246, 175, 5]];

let mode = 'ready';     // ready | serve | rally | point | over
let players = [];       // One for each side: 0 is left, 1 is right.
let ball = { x: 0, y: 0, vx: 0, vy: 0 };
let score = [0, 0];
let server = 0;
let wait = 0;           // Time left in the serve hold or the pause after a point.
let overFor = 0;
let clock = 0;

/** Start a match. `humans[side]` is true when a person plays that side. */
function startMatch(humans) {
  players = [0, 1].map((side) => ({ side, human: humans[side], x: HOME_X[side], y: GROUND_Y, vy: 0, error: 0 }));
  score = [0, 0];
  fx.clear();
  serve(Math.random() < 0.5 ? 0 : 1);
  Kit.tune([330, 440, 554, 659]);
}

/** Put the players at home and hold the ball above the serving side. */
function serve(side) {
  server = side;
  players.forEach((player) => { player.x = HOME_X[player.side]; player.y = GROUND_Y; player.vy = 0; });
  ball = { x: HOME_X[side], y: GROUND_Y - PLAYER_RADIUS - SERVE_HEIGHT, vx: 0, vy: 0 };
  wait = SERVE_HOLD_SECONDS;
  mode = 'serve';
}

/** Return where the ball comes down to head height, or null when it goes up and away. */
function landingX() {
  const sim = { ...ball };
  const dt = 1 / 30;
  for (let i = 0; i < 150; i++) {
    sim.vy += BALL_GRAVITY * dt;
    sim.x += sim.vx * dt;
    sim.y += sim.vy * dt;
    if (sim.x < BALL_RADIUS || sim.x > Kit.WIDTH - BALL_RADIUS) sim.vx = -sim.vx;
    if (sim.vy > 0 && sim.y > GROUND_Y - PLAYER_RADIUS - BALL_RADIUS) return sim.x;
  }
  return null;
}

/** Return what a robot does in this step: { x: -1 | 0 | 1, jump: boolean }. */
function robotMove(player) {
  const forward = player.side === 0 ? 1 : -1;
  const land = landingX();
  const mine = land !== null && (player.side === 0 ? land < NET_X : land > NET_X);
  // Stand a little behind the ball, so that a hit sends it over the net.
  const target = mine ? land - forward * 5 + player.error : HOME_X[player.side];
  const delta = target - player.x;
  const near = Math.abs(ball.x - player.x) < PLAYER_RADIUS + BALL_RADIUS + 6;
  const jump = mine && near && ball.vy > 0 && ball.y < player.y - 36 && ball.y > player.y - 72
    && Math.random() < ROBOT_JUMP_CHANCE;
  return { x: Math.abs(delta) < 2 ? 0 : Math.sign(delta) * ROBOT_SPEED_FACTOR, jump };
}

/** Move one player for one step. */
function updatePlayer(player, dt) {
  const input = Kit.inputs[player.side];
  const move = player.human ? { x: input.x, jump: input.mainPressed || input.y < 0 } : robotMove(player);
  const low = player.side === 0 ? PLAYER_RADIUS : NET_X + NET_HALF_WIDTH + PLAYER_RADIUS;
  const high = player.side === 0 ? NET_X - NET_HALF_WIDTH - PLAYER_RADIUS : Kit.WIDTH - PLAYER_RADIUS;
  player.x = Math.max(low, Math.min(high, player.x + move.x * PLAYER_SPEED * dt));
  if (move.jump && player.y >= GROUND_Y) {
    player.vy = -PLAYER_JUMP;
    Kit.tone(220, 0.1, { to: 440, volume: 0.06 });
  }
  player.vy += PLAYER_GRAVITY * dt;
  player.y = Math.min(GROUND_Y, player.y + player.vy * dt);
  if (player.y >= GROUND_Y) player.vy = 0;
}

/** Push the ball out of a circle at (cx, cy) that moves at (cvx, cvy), and bounce it. */
function bounceOffCircle(cx, cy, radius, cvx, cvy, minSpeed) {
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const distance = Math.hypot(dx, dy);
  const reach = radius + BALL_RADIUS;
  if (distance >= reach || distance === 0) return false;
  const nx = dx / distance;
  const ny = dy / distance;
  ball.x = cx + nx * reach;
  ball.y = cy + ny * reach;
  const closing = (ball.vx - cvx) * nx + (ball.vy - cvy) * ny;
  if (closing < 0) {
    ball.vx -= (1 + BOUNCE) * closing * nx;
    ball.vy -= (1 + BOUNCE) * closing * ny;
  }
  const away = ball.vx * nx + ball.vy * ny;
  if (away < minSpeed) {
    ball.vx += (minSpeed - away) * nx;
    ball.vy += (minSpeed - away) * ny;
  }
  return true;
}

/** Move the ball for one step and find what it hits. */
function updateBall(dt) {
  const beforeX = ball.x;
  ball.vy += BALL_GRAVITY * dt;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_MAX_SPEED) { ball.vx *= BALL_MAX_SPEED / speed; ball.vy *= BALL_MAX_SPEED / speed; }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  if (ball.x < BALL_RADIUS) { ball.x = BALL_RADIUS; ball.vx = Math.abs(ball.vx) * BOUNCE; }
  if (ball.x > Kit.WIDTH - BALL_RADIUS) { ball.x = Kit.WIDTH - BALL_RADIUS; ball.vx = -Math.abs(ball.vx) * BOUNCE; }

  for (const player of players) {
    if (bounceOffCircle(player.x, player.y, PLAYER_RADIUS, 0, player.vy, HIT_MIN_SPEED)) {
      // A ball that goes straight up would come down on the same head for all time.
      if (Math.abs(ball.vx) < STRAIGHT_UP_SPEED) ball.vx = (player.side === 0 ? 1 : -1) * Kit.random(15, 35);
      fx.burst(ball.x, ball.y, SIDE_COLORS[player.side], 5, 40);
      Kit.tone(player.side === 0 ? 392 : 494, 0.09, { to: 600 });
      // A robot judges the next ball again, with a new error.
      players.forEach((p) => { p.error = Kit.random(-ROBOT_ERROR, ROBOT_ERROR); });
    }
  }

  if (ball.y > NET_TOP && Math.abs(ball.x - NET_X) < NET_HALF_WIDTH + BALL_RADIUS) {
    const side = beforeX < NET_X ? -1 : 1;
    ball.x = NET_X + side * (NET_HALF_WIDTH + BALL_RADIUS);
    ball.vx = side * Math.abs(ball.vx) * BOUNCE;
  } else if (bounceOffCircle(NET_X, NET_TOP, NET_HALF_WIDTH, 0, 0, 0)) {
    Kit.tone(180, 0.05, { volume: 0.06 });
  }

  if (ball.y >= GROUND_Y - BALL_RADIUS) {
    ball.y = GROUND_Y - BALL_RADIUS;
    pointFor(ball.x < NET_X ? 1 : 0);
  }
}

/** The ball landed: `side` gets a point. */
function pointFor(side) {
  score[side] += 1;
  server = side;
  fx.burst(ball.x, GROUND_Y, '#c9c4d6', 16, 80);
  fx.shake(3);
  fx.pop('POINT!', HOME_X[side], 70, SIDE_COLORS[side]);
  Kit.noise(0.2);
  if (score[side] >= WIN_POINTS) {
    mode = 'over';
    overFor = 0;
    Kit.tune([523, 659, 784, 1047, 784, 1047], 0.1);
  } else {
    mode = 'point';
    wait = POINT_PAUSE_SECONDS;
    Kit.tune([659, 880], 0.08);
  }
}

/** Do one step of the game. */
function update(dt) {
  clock += dt;
  fx.update(dt);
  if (mode === 'ready') {
    if (Kit.attract) startMatch([false, false]);
    else if (lobby.update(dt)) startMatch(lobby.joined);
  } else if (mode === 'serve' || mode === 'rally') {
    players.forEach((player) => updatePlayer(player, dt));
    if (mode === 'rally') updateBall(dt);
    else if ((wait -= dt) <= 0) mode = 'rally';
  } else if (mode === 'point') {
    if ((wait -= dt) <= 0) serve(server);
  } else {
    overFor += dt;
    const pressed = Kit.inputs.some((input) => input.mainPressed);
    if (Kit.attract) {
      if (overFor > DEMO_OVER_SECONDS) startMatch([false, false]);
    } else if ((pressed && overFor > OVER_LOCK_SECONDS) || overFor > OVER_IDLE_SECONDS) {
      lobby.reset();
      mode = 'ready';
    }
  }
}

/** Draw space, the Earth, and the ground of the moon. */
function drawBackdrop() {
  ctx.fillStyle = '#07061a';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  stars.forEach((star) => {
    ctx.fillStyle = Math.sin(clock * 1.5 + star.phase) > 0 ? '#ffffff' : '#6d6a99';
    ctx.fillRect(star.x, star.y, 1, 1);
  });
  Kit.disc(ctx, EARTH_X, EARTH_Y, 14, '#2f6fe0');
  ctx.fillStyle = '#3fbf6a';
  ctx.fillRect(EARTH_X - 9, EARTH_Y - 7, 8, 5);
  ctx.fillRect(EARTH_X - 6, EARTH_Y - 2, 6, 6);
  ctx.fillRect(EARTH_X + 3, EARTH_Y + 2, 8, 5);
  ctx.fillRect(EARTH_X + 5, EARTH_Y - 10, 4, 3);
  ctx.fillStyle = '#e8f2ff';
  ctx.fillRect(EARTH_X - 7, EARTH_Y - 12, 7, 2);
  ctx.fillRect(EARTH_X + 1, EARTH_Y + 10, 7, 2);
  ctx.fillStyle = '#8f8aa3';
  ctx.fillRect(0, GROUND_Y, Kit.WIDTH, Kit.HEIGHT - GROUND_Y);
  ctx.fillStyle = '#c9c4d6';
  ctx.fillRect(0, GROUND_Y, Kit.WIDTH, 2);
  craters.forEach(([x, y, width]) => {
    ctx.fillStyle = '#6a657e';
    ctx.fillRect(x - width, y, width * 2, 3);
    ctx.fillStyle = '#a9a4bb';
    ctx.fillRect(x - width + 1, y + 3, width * 2 - 2, 1);
  });
}

/** Draw the net, the players, and the ball with its shadow. */
function drawCourt() {
  for (let y = NET_TOP; y < GROUND_Y; y += 4) {
    ctx.fillStyle = (y - NET_TOP) % 8 === 0 ? '#ffffff' : '#b48cff';
    ctx.fillRect(NET_X - NET_HALF_WIDTH, y, NET_HALF_WIDTH * 2, 4);
  }
  Kit.disc(ctx, NET_X, NET_TOP, 3, '#ffffff');

  for (const player of players) {
    ctx.fillStyle = 'rgb(0 0 0 / 35%)';
    ctx.fillRect(Math.round(player.x) - 12, GROUND_Y + 1, 24, 2);
    drawDome(player.x, player.y, PLAYER_RADIUS, SIDE_DARK[player.side]);
    drawDome(player.x, player.y, PLAYER_RADIUS - 2, SIDE_COLORS[player.side]);
    // One eye that looks at the ball.
    const forward = player.side === 0 ? 1 : -1;
    const eyeX = Math.round(player.x) + forward * 6;
    const eyeY = Math.round(player.y) - 10;
    const angle = Math.atan2(ball.y - eyeY, ball.x - eyeX);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(eyeX - 3, eyeY - 3, 6, 6);
    ctx.fillStyle = '#10102a';
    ctx.fillRect(eyeX + Math.round(Math.cos(angle) * 1.6) - 1, eyeY + Math.round(Math.sin(angle) * 1.6) - 1, 3, 3);
  }

  const height = GROUND_Y - ball.y;
  const shadow = Math.max(2, Math.round(7 - height / 30));
  ctx.fillStyle = 'rgb(0 0 0 / 35%)';
  ctx.fillRect(Math.round(ball.x) - shadow, GROUND_Y + 1, shadow * 2, 2);
  if (ball.y < -BALL_RADIUS) {
    // The ball is above the screen: show where it is.
    Kit.text(ctx, '*', ball.x, 2, { color: '#ffffff', align: 'center' });
  } else {
    Kit.disc(ctx, ball.x, ball.y, BALL_RADIUS, '#d6d2e6');
    Kit.disc(ctx, ball.x - 1, ball.y - 1, BALL_RADIUS - 2, '#ffffff');
  }
}

/** Draw the top half of a circle that stands on (x, baseY). */
function drawDome(x, baseY, radius, color) {
  ctx.fillStyle = color;
  for (let dy = -radius; dy <= 0; dy++) {
    const half = Math.floor(Math.sqrt((radius + 0.5) ** 2 - dy * dy));
    ctx.fillRect(Math.round(x) - half, Math.round(baseY) + dy - 1, half * 2 + 1, 1);
  }
}

/** Draw the score of each side. */
function drawHud() {
  Kit.text(ctx, score[0], 100, 8, { color: SIDE_COLORS[0], scale: 3, align: 'center', shadow: '#000' });
  Kit.text(ctx, score[1], 220, 8, { color: SIDE_COLORS[1], scale: 3, align: 'center', shadow: '#000' });
  Kit.text(ctx, `FIRST TO ${WIN_POINTS}`, NET_X, 8, { color: '#9aa0bd', align: 'center' });
}

/** Draw the ready screen: the name, how to play, and the lobby. */
function drawReady() {
  const bob = Math.round(Math.sin(clock * 2.5) * 2);
  Kit.text(ctx, 'MOON VOLLEY', Kit.WIDTH / 2, 14 + bob, { color: '#b48cff', scale: 3, align: 'center', shadow: '#3a2470' });
  Kit.controlRow(ctx, 44, [
    { stick: 'lr', text: 'MOVE', color: '#e6e0ff' },
    { buttons: [Kit.BUTTON.main], text: 'JUMP', color: '#e6e0ff' },
  ]);
  const lines = ['KEEP THE BALL OFF YOUR GROUND', `FIRST TO ${WIN_POINTS} WINS. ONE PLAYER PLAYS A ROBOT`];
  lines.forEach((line, index) => {
    Kit.text(ctx, line, Kit.WIDTH / 2, 77 + index * 11, { color: '#e6e0ff', align: 'center', shadow: '#000' });
  });
  Kit.drawLobby(ctx, lobby, 98);
}

/** Draw the end of a match. */
function drawOver() {
  const winner = score[0] > score[1] ? 0 : 1;
  const name = players[winner].human ? `P${winner + 1}` : 'ROBOT';
  Kit.text(ctx, `${name} WINS!`, Kit.WIDTH / 2, 40, { color: SIDE_COLORS[winner], scale: 4, align: 'center', shadow: '#000' });
  if (!Kit.attract && overFor > OVER_LOCK_SECONDS && Math.floor(clock * 2.5) % 2 === 0) {
    Kit.control(ctx, Kit.WIDTH / 2, 76, { buttons: [Kit.BUTTON.main], text: 'PLAY AGAIN', align: 'center' });
  }
}

/** Draw one frame. */
function draw() {
  ctx.save();
  ctx.translate(...fx.offset());
  drawBackdrop();
  if (mode !== 'ready') drawCourt();
  fx.draw(ctx);
  ctx.restore();
  if (mode === 'ready') drawReady();
  else drawHud();
  if (mode === 'over') drawOver();
}

Kit.run(update, draw);
