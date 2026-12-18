// Moon Volley: volleyball on the moon, where the ball falls slowly. Each side
// has one player. When the ball lands on a side, the other side gets a point;
// the first side with 5 points wins. With one player, a robot plays the other
// side. As a demo, two robots play each other.
//
// Feel (docs/sound-and-feel.md): a hit stops the world for a time that grows
// with the speed of the hit, the ball squashes along its flight, the players
// squash and stretch on jumps and landings, jumps use the kit's coyote time
// and jump buffer, and all bodies are drawn between steps. The music follows
// the match: the lobby song, the kickoff jingle, the main song (more intense
// at match point), and a jingle at the end. sound.js has the sounds.

const WIN_POINTS = 5;
const GROUND_Y = 150;
const NET_X = Kit.WIDTH / 2;
const NET_TOP = 102;
const NET_HALF_WIDTH = 2;
const PLAYER_RADIUS = 16;
const PLAYER_SPEED = 125;           // Game pixels per second.
const PLAYER_JUMP = 165;            // Game pixels per second, up, at take-off.
const PLAYER_GRAVITY = 330;         // Game pixels per second per second.
const JUMP_RELEASE_SPEED = 70;      // A jump button let go early cuts the rise to this speed: a short hop.
const BALL_RADIUS = 7;
const BALL_GRAVITY = 150;
const BALL_MAX_SPEED = 230;
const HIT_MIN_SPEED = 135;          // A hit sends the ball away at this speed or more.
const STRAIGHT_UP_SPEED = 10;       // Below this sideways speed, a hit adds a push to the net.
const BOUNCE = 0.85;                // Part of the speed the ball keeps on the net and walls.
const HIT_COOLDOWN = 0.12;          // s: one touch makes one hit event, not one in each step of contact.
const SOFT_HIT_SPEED = 120;         // Closing speed (px/s) below which a hit is a soft touch: no hitstop.
const SPIKE_SPEED = 330;            // Closing speed (px/s) from which a hit is a spike: a jump into a falling ball.
const HIT_PITCH_LOW = -5;           // Semitones of the hit sound at a soft touch ...
const HIT_PITCH_HIGH = 7;           // ... and at the speed of a spike.
const SIDE_PITCH = [0, 2];          // Semitones added to the hit and jump sounds of each side.
const JUMP_PITCH = [0, 5];          // Semitones of the jump sound of each side: F and Bb.
const POINT_PITCH = [0, 7];         // Semitones of the point call of each side: F major and C major.
const SPIKE_SHAKE = 2;              // Game pixels.
const GROUND_SHAKE = 3;
const FINAL_SHAKE = 4;
const BALL_STRETCH = 0.18;          // The ball is this much longer along its flight at full speed.
const SOFT_SQUASH = 0.18;           // Ball squash on a soft touch, a hit, a spike, the net, the ground.
const HIT_SQUASH = 0.3;
const SPIKE_SQUASH = 0.45;
const NET_SQUASH = 0.2;
const GROUND_SQUASH = 0.5;
const JUMP_STRETCH = -0.25;         // Player shape at take-off.
const LAND_SQUASH_MIN = 0.15;       // Player shape at landing, from a short hop to a full jump.
const LAND_SQUASH_MAX = 0.35;
const LOOSE_BOUNCE = 0.5;           // After a point, the ball bounces on with this part of its speed.
const LOOSE_FRICTION = 0.6;         // Part of the sideways speed it keeps at each bounce.
const LOOSE_STOP_SPEED = 30;        // px/s: below this, the ball stops bouncing.
const BOUNCE_PITCH_STEP = 2;        // Semitones higher for each later bounce.
const SERVE_HEIGHT = 70;            // The serve starts this far above the server.
const SERVE_HOLD_SECONDS = 1.1;     // The ball hangs this long before it drops.
const SERVE_CUE_SECONDS = 0.5;      // The ready tick plays this long before the drop.
const POINT_PAUSE_SECONDS = 1.5;
const OVER_LOCK_SECONDS = 1.5;
const OVER_IDLE_SECONDS = 30;
const DEMO_OVER_SECONDS = 3;
const TITLE_DROP_SECONDS = 0.5;     // The end title falls into place in this time.
const SCORE_HOP_SECONDS = 0.35;     // A new score jumps up and comes down in this time.
const SCORE_HOP_HEIGHT = 5;         // Game pixels.
const ROBOT_AIM_FRONT = 8;          // A robot stands from this many pixels in front of the ball ...
const ROBOT_AIM_BACK = 18;          // ... to this many behind it: in front, the ball can go back to its own side.
const ROBOT_MISREAD = 30;           // Game pixels: a robot misreads where a ball at full speed comes down by up to this.
const ROBOT_SPEED_FACTOR = 0.9;     // Part of a person's speed.
const ROBOT_REACTION = 0.18;        // s: a robot sees a change of the ball's flight this late.
const ROBOT_DEADZONE = 3;           // Game pixels: a robot this near its target stands still.
const ROBOT_EASE_DISTANCE = 12;     // Game pixels: nearer than this, a robot slows down.
const ROBOT_JUMP_CHANCE = 0.5;      // Chance that a robot jumps for a ball.
const SIDE_COLORS = [Kit.playerColor(1), Kit.playerColor(2)];
const SIDE_DARK = ['#1f5fa6', '#b3861a'];
const DUST_COLOR = '#d9d4e6';
const HOME_X = [80, 240];
const EARTH_X = 296;
const EARTH_Y = 30;
const KICKOFF_SONG = Kit.sound.library.songs.kickoff;
const KICKOFF_BEATS = KICKOFF_SONG.length / KICKOFF_SONG.rows;   // The first serve drops when the jingle ends...
const KICKOFF_SECONDS = KICKOFF_SONG.seconds;                     // ...on the first beat of the main song.

const ctx = Kit.screen();
const fx = Kit.effects();
const lobby = Kit.lobby(2);
const stop = Kit.feel.hitstop();
const ballSquash = Kit.feel.squash();
const stars = Array.from({ length: 60 }, () => (
  { x: Math.floor(Kit.random(0, Kit.WIDTH)), y: Math.floor(Kit.random(0, 120)), phase: Kit.random(0, 6) }));
const craters = [[30, 160, 9], [118, 170, 6], [204, 162, 10], [282, 171, 7], [70, 174, 4], [246, 175, 5]];

let mode = 'ready';     // ready | serve | rally | point | over
let players = [];       // One for each side: 0 is left, 1 is right.
// The ball. `flight` counts the changes of its path (a hit, a bounce), so that a robot sees each one.
let ball = { x: 0, y: 0, vx: 0, vy: 0, flight: 0, bounces: 0 };
let score = [0, 0];
let scoreHop = [0, 0];  // Time left in the hop of each side's score.
let server = 0;
let wait = 0;           // Time left in the serve hold or the pause after a point.
let serveHold = 0;      // The length of this serve's hold.
let kickoff = false;    // True while the first serve of a match waits for the kickoff jingle.
let mainQueued = false; // The main song is on the clock for the end of the kickoff jingle.
let matchPoint = false; // True from the point that puts a side one point from the win.
let overFor = 0;
let clock = 0;
let lobbyCount = 0;     // The whole seconds of the lobby's countdown that were shown last.

/** Make the player of `side`; `human` is true when a person plays it. */
function newPlayer(side, human) {
  return {
    side, human, x: HOME_X[side], y: GROUND_Y, vx: 0, vy: 0, grounded: true, wasUp: false,
    jumper: Kit.feel.jump(), shape: Kit.feel.squash(), hitCooldown: 0,
    robot: { flight: -1, react: 0, target: HOME_X[side], willJump: false },
  };
}

/** Start a match. `humans[side]` is true when a person plays that side. */
function startMatch(humans) {
  players = [0, 1].map((side) => newPlayer(side, humans[side]));
  players.forEach((player) => Kit.feel.mark(player));
  score = [0, 0];
  scoreHop = [0, 0];
  matchPoint = false;
  fx.clear();
  Kit.music.intensity(0);
  Kit.music.play('kickoff');
  kickoff = true;
  mainQueued = false;
  serve(Math.random() < 0.5 ? 0 : 1, KICKOFF_SECONDS);
}

/** Hold the ball above the serving side for `hold` seconds. The players stay where they are. */
function serve(side, hold) {
  server = side;
  ball = { x: HOME_X[side], y: GROUND_Y - PLAYER_RADIUS - SERVE_HEIGHT, vx: 0, vy: 0, flight: ball.flight + 1, bounces: 0 };
  Kit.feel.mark(ball);
  ballSquash.hit(0);
  wait = hold;
  serveHold = hold;
  mode = 'serve';
  // The score line says MATCH POINT; the call says it at each serve.
  if (matchPoint && !kickoff) Kit.sound.play('matchPoint');
}

/**
 * Do one step of the serve hold: the ready tick, then the drop. The first
 * serve of a match drops on the song clock: one beat before the end of the
 * kickoff jingle, the main song and the serve sound go on the clock for its
 * end, and the ball drops when the main song starts.
 */
function updateServe(dt) {
  if (kickoff) {
    updateKickoff();
    return;
  }
  const before = wait;
  wait -= dt;
  if (before > SERVE_CUE_SECONDS && wait <= SERVE_CUE_SECONDS) Kit.sound.play('count');
  if (wait > 0) return;
  mode = 'rally';
  Kit.sound.play('serve');
}

/** Do one step of the first serve of a match, on the beat of the kickoff jingle. */
function updateKickoff() {
  const beat = Kit.music.beat;
  if (beat === null) return;
  const main = Kit.music.playing === 'main';
  const beatsLeft = main ? -beat : KICKOFF_BEATS - beat;
  wait = Math.max(0, (beatsLeft / KICKOFF_BEATS) * KICKOFF_SECONDS);
  if (!mainQueued && !main && beat >= KICKOFF_BEATS - 1) {
    mainQueued = true;
    Kit.music.play('main', { quantize: KICKOFF_BEATS, fade: 0 });
    Kit.sound.play('serve', { quantize: KICKOFF_BEATS });
  }
  if (main && beat >= 0) {
    mode = 'rally';
    kickoff = false;
    wait = 0;
    fx.pop('GO!', ball.x, ball.y - 18, '#ffffff', { scale: 2 });
  }
}

/** Return where the ball comes down to head height, or null when it goes up and away. */
function landingX() {
  const sim = { ...ball };
  const dt = Kit.STEP;
  for (let i = 0; i < 400; i++) {
    sim.vy += BALL_GRAVITY * dt;
    sim.x += sim.vx * dt;
    sim.y += sim.vy * dt;
    if (sim.x < BALL_RADIUS || sim.x > Kit.WIDTH - BALL_RADIUS) sim.vx = -sim.vx;
    if (sim.vy > 0 && sim.y > GROUND_Y - PLAYER_RADIUS - BALL_RADIUS) return sim.x;
  }
  return null;
}

/**
 * Plan a robot's place for the ball's present flight: under the ball where it
 * comes down on the robot's side, a little behind it, with an error. A robot
 * plans once for each flight, a short time after the flight starts, so that
 * it reacts like a person and does not twitch with each step.
 */
function planRobot(player) {
  const { robot } = player;
  const forward = player.side === 0 ? 1 : -1;
  const land = mode === 'point' ? null : landingX();
  const mine = land !== null && (player.side === 0 ? land < NET_X : land > NET_X);
  // Stand a little behind the ball, so that a hit sends it over the net. A fast
  // ball is hard to read: the error grows with its speed, so a spike can beat a robot.
  const misread = Kit.random(-1, 1) * ROBOT_MISREAD * Math.min(1, Math.hypot(ball.vx, ball.vy) / BALL_MAX_SPEED);
  robot.target = mine ? land + misread - forward * Kit.random(-ROBOT_AIM_FRONT, ROBOT_AIM_BACK) : HOME_X[player.side];
  robot.willJump = mine && Math.random() < ROBOT_JUMP_CHANCE;
}

/** Return what a robot does in this step: { x: -1 to 1, jump: boolean, hold: boolean }. */
function robotMove(player, dt) {
  const { robot } = player;
  if (robot.flight !== ball.flight) {
    robot.flight = ball.flight;
    robot.react = ROBOT_REACTION;
  }
  if (robot.react > 0 && (robot.react -= dt) <= 0) planRobot(player);
  const delta = robot.target - player.x;
  // Slow down near the target instead of stepping past it and back.
  const x = Math.abs(delta) < ROBOT_DEADZONE ? 0
    : Kit.feel.clamp(delta / ROBOT_EASE_DISTANCE, -1, 1) * ROBOT_SPEED_FACTOR;
  const near = Math.abs(ball.x - player.x) < PLAYER_RADIUS + BALL_RADIUS + 6;
  const jump = robot.willJump && mode === 'rally' && near && ball.vy > 0
    && ball.y < player.y - 36 && ball.y > player.y - 72;
  return { x, jump, hold: true };
}

/** Return what a person does in this step: the stick moves, button 0 or the stick up jumps. */
function humanMove(player) {
  const input = Kit.inputs[player.side];
  const up = input.y < 0;
  const jump = input.mainPressed || (up && !player.wasUp);
  player.wasUp = up;
  return { x: input.x, jump, hold: input.main || up };
}

/**
 * Move one player for one step. The jump uses the kit's coyote time and jump
 * buffer. An `idle` player takes no input: it only falls and lands.
 */
function updatePlayer(player, dt, idle = false) {
  Kit.feel.mark(player);
  player.shape.update(dt);
  player.hitCooldown = Math.max(0, player.hitCooldown - dt);
  const move = idle ? { x: 0, jump: false, hold: false } : player.human ? humanMove(player) : robotMove(player, dt);
  const low = player.side === 0 ? PLAYER_RADIUS : NET_X + NET_HALF_WIDTH + PLAYER_RADIUS;
  const high = player.side === 0 ? NET_X - NET_HALF_WIDTH - PLAYER_RADIUS : Kit.WIDTH - PLAYER_RADIUS;
  // Before the move, so that a press on the ground moves the player in this step.
  if (player.jumper.update(dt, player.grounded, move.jump)) takeOff(player);
  const lastX = player.x;
  player.x = Kit.feel.clamp(player.x + move.x * PLAYER_SPEED * dt, low, high);
  player.vx = (player.x - lastX) / dt;
  // A short press makes a short hop.
  if (!move.hold && player.vy < -JUMP_RELEASE_SPEED) player.vy = -JUMP_RELEASE_SPEED;
  player.vy += PLAYER_GRAVITY * dt;
  player.y += player.vy * dt;
  if (player.y >= GROUND_Y) {
    const landing = !player.grounded;
    if (landing) land(player);
    player.y = GROUND_Y;
    player.vy = 0;
    player.grounded = true;
    // A press that waits in the jump buffer jumps in the step the feet land.
    if (landing && player.jumper.landed()) takeOff(player);
  }
}

/** A player's jump starts: up, stretched, with its sound. */
function takeOff(player) {
  player.vy = -PLAYER_JUMP;
  player.grounded = false;
  player.shape.hit(JUMP_STRETCH);
  Kit.sound.play('jump', { pitch: JUMP_PITCH[player.side] });
}

/** A player's feet touch the moon: squash by the fall speed, a puff of dust, a soft sound. */
function land(player) {
  const t = Kit.feel.clamp(player.vy / PLAYER_JUMP, 0, 1);
  player.shape.hit(Kit.feel.lerp(LAND_SQUASH_MIN, LAND_SQUASH_MAX, t));
  fx.burst(player.x - PLAYER_RADIUS + 3, GROUND_Y - 1, DUST_COLOR, 3, 30);
  fx.burst(player.x + PLAYER_RADIUS - 3, GROUND_Y - 1, DUST_COLOR, 3, 30);
  Kit.sound.play('touchdown', { pitch: SIDE_PITCH[player.side] });
}

/**
 * Push the ball out of a circle at (cx, cy) that moves at (cvx, cvy), and
 * bounce it. Return null when the ball does not touch the circle, else the
 * speed at which the two came together (px/s, 0 or more).
 */
function bounceOffCircle(cx, cy, radius, cvx, cvy, minSpeed) {
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const distance = Math.hypot(dx, dy);
  const reach = radius + BALL_RADIUS;
  if (distance >= reach || distance === 0) return null;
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
  ball.flight += 1;
  return Math.max(0, -closing);
}

/**
 * A player hit the ball at `closing` px/s. The hitstop, the squash, the
 * particles and the pitch of the sound all grow with that speed: a soft
 * touch has no stop, a hit a light stop, a spike a medium stop and a shake.
 */
function hitBall(player, closing) {
  // A ball that goes straight up would come down on the same head for all time.
  if (Math.abs(ball.vx) < STRAIGHT_UP_SPEED) ball.vx = (player.side === 0 ? 1 : -1) * Kit.random(15, 35);
  if (player.hitCooldown > 0) return;
  player.hitCooldown = HIT_COOLDOWN;
  const color = SIDE_COLORS[player.side];
  if (closing >= SPIKE_SPEED) {
    stop.start(Kit.feel.FEEL.hitstop.medium);
    fx.shake(SPIKE_SHAKE);
    fx.burst(ball.x, ball.y, color, 10, 70);
    fx.burst(ball.x, ball.y, '#ffffff', 4, 50);
    ballSquash.hit(SPIKE_SQUASH);
    Kit.sound.play('spike', { pitch: SIDE_PITCH[player.side] + Kit.feel.clamp((closing - SPIKE_SPEED) / 20, 0, 3) });
    return;
  }
  const t = Kit.feel.clamp(closing / SPIKE_SPEED, 0, 1);
  if (closing >= SOFT_HIT_SPEED) stop.start(Kit.feel.FEEL.hitstop.light);
  fx.burst(ball.x, ball.y, color, closing >= SOFT_HIT_SPEED ? 6 : 3, 40);
  ballSquash.hit(closing >= SOFT_HIT_SPEED ? HIT_SQUASH : SOFT_SQUASH);
  Kit.sound.play('hit', { pitch: SIDE_PITCH[player.side] + Kit.feel.lerp(HIT_PITCH_LOW, HIT_PITCH_HIGH, t) });
}

/** Move the ball for one step under gravity, off the walls and the net. Return true when it reaches the ground. */
function moveBall(dt) {
  const beforeX = ball.x;
  ball.vy += BALL_GRAVITY * dt;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_MAX_SPEED) { ball.vx *= BALL_MAX_SPEED / speed; ball.vy *= BALL_MAX_SPEED / speed; }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  const wallHit = ball.x < BALL_RADIUS || ball.x > Kit.WIDTH - BALL_RADIUS;
  if (ball.x < BALL_RADIUS) { ball.x = BALL_RADIUS; ball.vx = Math.abs(ball.vx) * BOUNCE; }
  if (ball.x > Kit.WIDTH - BALL_RADIUS) { ball.x = Kit.WIDTH - BALL_RADIUS; ball.vx = -Math.abs(ball.vx) * BOUNCE; }

  if (ball.y > NET_TOP && Math.abs(ball.x - NET_X) < NET_HALF_WIDTH + BALL_RADIUS) {
    const side = beforeX < NET_X ? -1 : 1;
    ball.x = NET_X + side * (NET_HALF_WIDTH + BALL_RADIUS);
    ball.vx = side * Math.abs(ball.vx) * BOUNCE;
    ball.flight += 1;
    Kit.sound.play('wall');
  } else if (bounceOffCircle(NET_X, NET_TOP, NET_HALF_WIDTH, 0, 0, 0) !== null) {
    ballSquash.hit(NET_SQUASH);
    Kit.sound.play('net');
  } else if (wallHit) {
    ball.flight += 1;
    Kit.sound.play('wall');
  }
  return ball.y >= GROUND_Y - BALL_RADIUS;
}

/** Do one step of the ball in a rally: the players hit it, and the ground ends the rally. */
function updateBall(dt) {
  Kit.feel.mark(ball);
  ballSquash.update(dt);
  const grounded = moveBall(dt);
  for (const player of players) {
    const closing = bounceOffCircle(player.x, player.y, PLAYER_RADIUS, player.vx, player.vy, HIT_MIN_SPEED);
    if (closing !== null) hitBall(player, closing);
  }
  if (grounded) {
    ball.y = GROUND_Y - BALL_RADIUS;
    pointFor(ball.x < NET_X ? 1 : 0);
  }
}

/** Do one step of the ball after a point: it bounces on, lower each time, and stops. */
function updateLooseBall(dt) {
  Kit.feel.mark(ball);
  ballSquash.update(dt);
  if (ball.bounces < 0) return;   // It lies still.
  if (!moveBall(dt)) return;
  ball.y = GROUND_Y - BALL_RADIUS;
  ball.vy = -ball.vy * LOOSE_BOUNCE;
  ball.vx *= LOOSE_FRICTION;
  ball.bounces += 1;
  if (-ball.vy < LOOSE_STOP_SPEED) {
    ball.vy = 0;
    ball.vx = 0;
    ball.bounces = -1;
    return;
  }
  ballSquash.hit(GROUND_SQUASH * 0.5);
  fx.burst(ball.x, GROUND_Y - 1, DUST_COLOR, 4, 35);
  Kit.sound.play('bounce', { pitch: BOUNCE_PITCH_STEP * ball.bounces });
}

/** The ball landed: `side` gets a point. A thud, dust, a stop and a shake; the last point is heavier. */
function pointFor(side) {
  score[side] += 1;
  scoreHop[side] = SCORE_HOP_SECONDS;
  server = side;
  const final = score[side] >= WIN_POINTS;
  // The ball bounces back up off the moon dust.
  ball.vy = -Math.abs(ball.vy) * LOOSE_BOUNCE;
  ball.vx *= LOOSE_FRICTION;
  ball.flight += 1;
  ballSquash.hit(GROUND_SQUASH);
  fx.burst(ball.x, GROUND_Y - 1, DUST_COLOR, 18, 80);
  fx.burst(ball.x, GROUND_Y - 1, '#8f8aa3', 8, 50);
  fx.pop('POINT!', HOME_X[side], 70, SIDE_COLORS[side]);
  Kit.sound.play('ground');
  if (final) {
    stop.start(Kit.feel.FEEL.hitstop.heavy);
    fx.shake(FINAL_SHAKE);
    fx.flash(SIDE_COLORS[side]);
    endMatch(side);
    return;
  }
  stop.start(Kit.feel.FEEL.hitstop.medium);
  fx.shake(GROUND_SHAKE);
  Kit.sound.play('point', { pitch: POINT_PITCH[side] });
  if (!matchPoint && Math.max(...score) === WIN_POINTS - 1) {
    matchPoint = true;
    Kit.music.intensity(1);
  }
  mode = 'point';
  wait = POINT_PAUSE_SECONDS;
}

/** `side` won the match: the round song stops for the end jingle. */
function endMatch(side) {
  mode = 'over';
  overFor = 0;
  // A person who loses to the robot hears the sad jingle; any other end is a win.
  const humanLost = !players[side].human && players[1 - side].human;
  Kit.music.play(humanLost ? 'defeat' : 'victory', { fade: 0.1 });
}

/** Go back to the ready screen and its song. */
function toReady() {
  lobby.reset();
  lobbyCount = 0;
  mode = 'ready';
  Kit.music.intensity(0);
  Kit.music.play('lobby');
}

/** Do one step of the ready screen: the lobby, with a tick at each second of its countdown. */
function updateReady(dt) {
  if (Kit.attract) { startMatch([false, false]); return; }
  const started = lobby.update(dt);
  const count = lobby.joined.includes(true) ? Math.ceil(lobby.seconds) : 0;
  if (count > 0 && lobbyCount > 0 && count < lobbyCount) Kit.sound.play('count');
  lobbyCount = count;
  if (started) startMatch(lobby.joined);
}

/** Do one step of the end screen: wait for a press, or go on by itself. */
function updateOver(dt) {
  overFor += dt;
  if (Kit.attract) {
    if (overFor > DEMO_OVER_SECONDS) startMatch([false, false]);
    return;
  }
  const pressed = Kit.inputs.some((input) => input.mainPressed);
  if (pressed && overFor > OVER_LOCK_SECONDS) {
    Kit.sound.play('select');
    toReady();
  } else if (overFor > OVER_IDLE_SECONDS) {
    toReady();
  }
}

/** Do one step of the game. */
function update(dt) {
  clock += dt;
  fx.update(dt);                       // Effects move in a hitstop too.
  scoreHop = scoreHop.map((left) => Math.max(0, left - dt));
  if (mode === 'ready') { updateReady(dt); return; }
  if (stop.update(dt)) return;         // The world is stopped.
  if (mode === 'over') {
    players.forEach((player) => updatePlayer(player, dt, true));
    updateLooseBall(dt);
    updateOver(dt);
    return;
  }
  players.forEach((player) => updatePlayer(player, dt));
  if (mode === 'serve') {
    Kit.feel.mark(ball);
    updateServe(dt);
  } else if (mode === 'rally') {
    updateBall(dt);
  } else if (mode === 'point') {
    updateLooseBall(dt);
    if ((wait -= dt) <= 0) serve(server, SERVE_HOLD_SECONDS);
  }
}

// ------------------------------------------------------------- drawing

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

/** Draw the net. */
function drawNet() {
  for (let y = NET_TOP; y < GROUND_Y; y += 4) {
    ctx.fillStyle = (y - NET_TOP) % 8 === 0 ? '#ffffff' : '#b48cff';
    ctx.fillRect(NET_X - NET_HALF_WIDTH, y, NET_HALF_WIDTH * 2, 4);
  }
  Kit.disc(ctx, NET_X, NET_TOP, 3, '#ffffff');
}

/** Draw one player at its place between steps, squashed or stretched, with an eye on the ball. */
function drawPlayer(player, alpha, ballX, ballY) {
  const x = Kit.feel.drawX(player, alpha);
  const y = Kit.feel.drawY(player, alpha);
  const sx = player.shape.x;
  const sy = player.shape.y;
  const shadow = Math.max(6, Math.round(12 - (GROUND_Y - y) / 6));
  ctx.fillStyle = 'rgb(0 0 0 / 35%)';
  ctx.fillRect(Math.round(x) - shadow, GROUND_Y + 1, shadow * 2, 2);
  drawDome(x, y, PLAYER_RADIUS * sx, PLAYER_RADIUS * sy, SIDE_DARK[player.side]);
  drawDome(x, y, (PLAYER_RADIUS - 2) * sx, (PLAYER_RADIUS - 2) * sy, SIDE_COLORS[player.side]);
  const forward = player.side === 0 ? 1 : -1;
  const eyeX = Math.round(x + forward * 6 * sx);
  const eyeY = Math.round(y - 10 * sy);
  const angle = Math.atan2(ballY - eyeY, ballX - eyeX);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(eyeX - 3, eyeY - 3, 6, 6);
  ctx.fillStyle = '#10102a';
  ctx.fillRect(eyeX + Math.round(Math.cos(angle) * 1.6) - 1, eyeY + Math.round(Math.sin(angle) * 1.6) - 1, 3, 3);
}

/**
 * Draw the ball at (x, y): an ellipse along its flight, longer the faster it
 * goes, and squashed along the same line for a short time after a hit.
 */
function drawBall(x, y) {
  const speed = Math.hypot(ball.vx, ball.vy);
  const angle = speed > 1 ? Math.atan2(ball.vy, ball.vx) : 0;
  const stretch = 1 + BALL_STRETCH * Math.min(1, speed / BALL_MAX_SPEED);
  const along = ballSquash.y * stretch;
  const across = 1 / along;
  drawEllipse(x, y, BALL_RADIUS * along, BALL_RADIUS * across, angle, '#d6d2e6');
  drawEllipse(x - 1, y - 1, (BALL_RADIUS - 2) * along, (BALL_RADIUS - 2) * across, angle, '#ffffff');
}

/** Draw the ball's shadow, the ball (or a mark when it is above the screen), and the serve timer. */
function drawBallAndShadow(x, y) {
  const height = GROUND_Y - y;
  const shadow = Math.max(2, Math.round(7 - height / 30));
  ctx.fillStyle = 'rgb(0 0 0 / 35%)';
  ctx.fillRect(Math.round(x) - shadow, GROUND_Y + 1, shadow * 2, 2);
  if (y < -BALL_RADIUS) {
    // The ball is above the screen: show where it is.
    Kit.text(ctx, '*', x, 2, { color: '#ffffff', align: 'center' });
    return;
  }
  if (mode === 'serve') drawServeTimer(x, y);
  drawBall(x, y);
}

/** Draw a ring of dots around the serve ball in the server's color: the lit part is the time left. */
function drawServeTimer(x, y) {
  const DOTS = 16;
  const RING = BALL_RADIUS + 5;
  const lit = Math.ceil((wait / serveHold) * DOTS);
  for (let i = 0; i < DOTS; i++) {
    const a = -Math.PI / 2 + (i / DOTS) * Math.PI * 2;
    const size = i < lit ? 2 : 1;   // The time left is bold; the time gone is faint.
    ctx.fillStyle = i < lit ? SIDE_COLORS[server] : 'rgb(255 255 255 / 20%)';
    ctx.fillRect(Math.round(x + Math.cos(a) * RING - size / 2), Math.round(y + Math.sin(a) * RING - size / 2), size, size);
  }
}

/** Fill the pixels of an ellipse with radii (rx, ry), turned by `angle`, centered on (x, y). */
function drawEllipse(x, y, rx, ry, angle, color) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const reach = Math.ceil(Math.max(rx, ry));
  const cx = Math.round(x);
  const cy = Math.round(y);
  ctx.fillStyle = color;
  for (let dy = -reach; dy <= reach; dy++) {
    let first = null;
    let last = null;
    for (let dx = -reach; dx <= reach; dx++) {
      const u = (dx * cos + dy * sin) / (rx + 0.5);
      const v = (-dx * sin + dy * cos) / (ry + 0.5);
      if (u * u + v * v > 1) continue;
      if (first === null) first = dx;
      last = dx;
    }
    if (first !== null) ctx.fillRect(cx + first, cy + dy, last - first + 1, 1);
  }
}

/** Draw the top half of an ellipse with radii (rx, ry) that stands on (x, baseY). */
function drawDome(x, baseY, rx, ry, color) {
  ctx.fillStyle = color;
  const height = Math.round(ry);
  for (let dy = -height; dy <= 0; dy++) {
    const t = dy / (ry + 0.5);
    const half = Math.floor((rx + 0.5) * Math.sqrt(Math.max(0, 1 - t * t)));
    ctx.fillRect(Math.round(x) - half, Math.round(baseY) + dy - 1, half * 2 + 1, 1);
  }
}

/** Draw the court: the net, the players and the ball, each between its last two steps. */
function drawCourt(alpha) {
  drawNet();
  const ballX = Kit.feel.drawX(ball, alpha);
  const ballY = Kit.feel.drawY(ball, alpha);
  players.forEach((player) => drawPlayer(player, alpha, ballX, ballY));
  drawBallAndShadow(ballX, ballY);
}

/** Draw the score of each side; a new point makes its number hop. */
function drawHud() {
  [0, 1].forEach((side) => {
    const t = 1 - scoreHop[side] / SCORE_HOP_SECONDS;
    const hop = scoreHop[side] > 0 ? Math.round(SCORE_HOP_HEIGHT * Math.sin(Math.PI * Kit.feel.ease.outQuad(t))) : 0;
    Kit.text(ctx, score[side], side === 0 ? 100 : 220, 8 - hop, { color: SIDE_COLORS[side], scale: 3, align: 'center', shadow: '#000' });
  });
  const urgent = matchPoint && mode !== 'over';
  Kit.text(ctx, urgent ? 'MATCH POINT' : `FIRST TO ${WIN_POINTS}`, NET_X, 8, { color: urgent ? '#ffffff' : '#9aa0bd', align: 'center' });
}

/** Draw the ready screen: the name, how to play, and the lobby (on the kit's dark plate). */
function drawReady() {
  const LOBBY_Y = 100;
  const bob = Math.round(Math.sin(clock * 2.5) * 2);
  Kit.text(ctx, 'MOON VOLLEY', Kit.WIDTH / 2, 14 + bob, { color: '#b48cff', scale: 3, align: 'center', shadow: '#3a2470' });
  Kit.controlRow(ctx, 44, [
    { stick: 'lr', text: 'MOVE', color: '#e6e0ff' },
    { buttons: [Kit.BUTTON.main], text: 'JUMP', color: '#e6e0ff' },
  ]);
  const lines = ['KEEP THE BALL OFF YOUR GROUND', `FIRST TO ${WIN_POINTS} WINS. ONE PLAYER PLAYS A ROBOT`];
  lines.forEach((line, index) => {
    Kit.text(ctx, line, Kit.WIDTH / 2, 78 + index * 10, { color: '#e6e0ff', align: 'center', shadow: '#000' });
  });
  Kit.drawLobby(ctx, lobby, LOBBY_Y);
}

/** Draw the end of a match: the winner's name drops in, the final score, and how to go on. */
function drawOver() {
  const winner = score[0] > score[1] ? 0 : 1;
  const name = players[winner].human ? `P${winner + 1}` : 'ROBOT';
  const t = Kit.feel.clamp(overFor / TITLE_DROP_SECONDS, 0, 1);
  const y = Math.round(Kit.feel.lerp(-24, 38, Kit.feel.ease.outBack(t)));
  // Scale 3 keeps the longest title ("ROBOT WINS!") clear of the Earth.
  Kit.text(ctx, `${name} WINS!`, Kit.WIDTH / 2, y, { color: SIDE_COLORS[winner], scale: 3, align: 'center', shadow: '#000' });
  if (!Kit.attract && overFor > OVER_LOCK_SECONDS && Math.floor(clock * 2.5) % 2 === 0) {
    Kit.control(ctx, Kit.WIDTH / 2, 70, { buttons: [Kit.BUTTON.main], text: 'PLAY AGAIN', align: 'center' });
  }
}

/** Draw one frame; `alpha` is how far the time is between the last step and the next. */
function draw(alpha) {
  ctx.save();
  ctx.translate(...fx.offset());       // Shake the world, not the text.
  drawBackdrop();
  if (mode !== 'ready') drawCourt(alpha);
  fx.draw(ctx);
  ctx.restore();
  if (mode === 'ready') drawReady();
  else drawHud();
  if (mode === 'over') drawOver();
}

Kit.music.play('lobby');
Kit.run(update, draw);
