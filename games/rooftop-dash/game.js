// Rooftop Dash: the runners go across the roofs of a city at night, faster
// and faster. A jumps, a held A jumps higher, and A in the air jumps one more
// time. A runner who falls into a gap or hits a wall or a vent is out. One or
// two players on the same roofs; the longest run wins. As a demo, two robots
// run.

const START_SPEED = 105;            // Game pixels per second.
const MAX_SPEED = 225;
const SPEED_GAIN = 3.2;             // Added to the speed each second.
const GRAVITY = 620;
const JUMP_SPEED = 210;
const JUMP_CUT_SPEED = 60;          // Rise speed that stays when A is released early.
const JUMPS = 2;                    // One from the roof and one in the air.
const SPRITE_SCALE = 2;
const RUNNER_HEIGHT = 9 * SPRITE_SCALE;
const RUNNER_HALF_WIDTH = 4;        // Half the part of the runner that can stand or hit.
const RUNNER_SCREEN_X = [92, 64];   // Where each player's runner is on the screen.
const LAND_MARGIN = 4;              // A runner this far below a roof edge still gets on it.
const VENT_WIDTH = 10;
const VENT_HEIGHT = 12;
const VENT_ROOF_WIDTH = 140;       // Only a roof wider than this can have a vent.
const ROOF_MIN_Y = 92;
const ROOF_MAX_Y = 146;
const FIRST_ROOF = { x: -40, width: 330, top: 132 };
const PIXELS_PER_METER = 10;
const OVER_LOCK_SECONDS = 1.5;
const OVER_IDLE_SECONDS = 30;
const DEMO_OVER_SECONDS = 2;
const PLAYER_COLORS = [Kit.playerColor(1), Kit.playerColor(2)];
const SKY_BANDS = ['#04141c', '#06202a', '#082d38', '#0a3c46', '#0d4d52', '#11615c'];

const RUN_FRAMES = [
  ['..hhh...', '..ssk...', '..sss...', '.cccccs.', 's.ccc...', '..ccc...', '..d.d...', '.d...d..', '.d....d.'],
  ['..hhh...', '..ssk...', '..sss...', 'scccc...', '..cccs..', '..ccc...', '..dd....', '..dd....', '..d.d...'],
];
const JUMP_FRAME = ['..hhh..s', '..ssk.c.', '..sss.c.', '.ccccc..', 's.ccc...', '..ccc...', '..d.dd..', '.d......', '........'];

const ctx = Kit.screen();
const fx = Kit.effects();
const lobby = Kit.lobby(2);
const skyline = [0.15, 0.4].map((depth, layer) => ({
  depth,
  color: layer === 0 ? '#0c3a40' : '#082a30',
  towers: Array.from({ length: 24 }, (_, i) => ({ x: i * 30, width: Math.floor(Kit.random(14, 28)), height: Math.floor(Kit.random(20, 60) + layer * 14) })),
}));

let mode = 'ready';     // ready | run | over
let runners = [];
let roofs = [];
let scroll = 0;         // How far the city has moved, in game pixels.
let speed = START_SPEED;
let overFor = 0;
let clock = 0;

/** Start a run with one runner for each `true` in `playing`. */
function startRun(playing) {
  runners = [];
  playing.forEach((isIn, index) => {
    if (isIn) runners.push({ index, screenX: RUNNER_SCREEN_X[index], y: FIRST_ROOF.top, vy: 0, onRoof: true, jumpsLeft: JUMPS, out: false, meters: 0 });
  });
  roofs = [{ ...FIRST_ROOF, vents: [], seed: 1 }];
  scroll = 0;
  speed = START_SPEED;
  fx.clear();
  mode = 'run';
  Kit.tune([330, 392, 494, 659]);
}

/** Add roofs to the right until the city reaches past the screen. */
function buildRoofs() {
  let last = roofs[roofs.length - 1];
  while (last.x + last.width < scroll + Kit.WIDTH + 60) {
    const gap = Math.max(16, speed * Kit.random(0.16, 0.34));
    const width = Math.floor(Kit.random(70, 170));
    const top = Math.round(Math.max(ROOF_MIN_Y, Math.min(ROOF_MAX_Y, last.top + Kit.random(-15, 24))));
    const x = last.x + last.width + gap;
    const vents = width > VENT_ROOF_WIDTH && Math.random() < 0.6 ? [x + width * Kit.random(0.5, 0.6)] : [];
    last = { x, width, top, vents, seed: Math.floor(Kit.random(1, 1000)) };
    roofs.push(last);
  }
  roofs = roofs.filter((roof) => roof.x + roof.width > scroll - 20);
}

/** Return the roof that is below a runner at city position `x`, if one is. */
function roofAt(x) {
  return roofs.find((roof) => x + RUNNER_HALF_WIDTH > roof.x && x - RUNNER_HALF_WIDTH < roof.x + roof.width);
}

/**
 * Return true when a runner in the air, with the speed `vy` up or down,
 * comes down on a roof and not on a vent.
 */
function landsSafely(runner, vy) {
  const dt = 1 / 30;
  let x = scroll + runner.screenX;
  let y = runner.y;
  while (y < Kit.HEIGHT) {
    const before = y;
    vy += GRAVITY * dt;
    y += vy * dt;
    x += speed * dt;
    const roof = roofAt(x);
    if (!roof || y < roof.top) continue;
    const onVent = roof.vents.some((ventX) => Math.abs(x - (ventX + VENT_WIDTH / 2)) < VENT_WIDTH + RUNNER_HALF_WIDTH);
    return before <= roof.top + LAND_MARGIN && !onVent;
  }
  return false;
}

/** Return what a robot does with the main button in this step: { press, hold }. */
function robotButton(runner) {
  const x = scroll + runner.screenX;
  const roof = roofAt(x);
  if (runner.onRoof && roof) {
    const toEdge = roof.x + roof.width - x;
    const vent = roof.vents.find((ventX) => ventX - x > 0 && ventX - x < speed * 0.16 + 8);
    return { press: toEdge < speed * 0.05 + 3 || Boolean(vent), hold: true };
  }
  if (landsSafely(runner, runner.vy)) return { press: false, hold: true };
  // The jump goes wrong: make it short if that helps, else jump again at its top.
  if (runner.vy < -JUMP_CUT_SPEED && landsSafely(runner, -JUMP_CUT_SPEED)) return { press: false, hold: false };
  return { press: runner.vy >= 0, hold: true };
}

/** A runner is out: throw it up and let it fall off the screen. */
function knockOut(runner) {
  runner.out = true;
  runner.onRoof = false;
  runner.vy = -140;
  fx.shake(4);
  fx.burst(runner.screenX, runner.y - 8, PLAYER_COLORS[runner.index], 16, 90);
  Kit.noise(0.25);
  Kit.tone(300, 0.4, { to: 50, type: 'sawtooth' });
}

/** Move one runner for one step. */
function updateRunner(runner, dt) {
  if (runner.out) {
    runner.vy += GRAVITY * dt;
    runner.y += runner.vy * dt;
    runner.screenX -= speed * 0.5 * dt;
    return;
  }
  const input = Kit.inputs[runner.index];
  const button = Kit.attract ? robotButton(runner) : { press: input.mainPressed, hold: input.main };
  if (button.press && runner.jumpsLeft > 0) {
    runner.vy = -JUMP_SPEED;
    runner.onRoof = false;
    runner.jumpsLeft -= 1;
    fx.burst(runner.screenX, runner.y, '#d8fff0', 4, 30);
    Kit.tone(runner.jumpsLeft ? 330 : 494, 0.1, { to: runner.jumpsLeft ? 660 : 988, volume: 0.07 });
  }
  if (!button.hold && runner.vy < -JUMP_CUT_SPEED) runner.vy = -JUMP_CUT_SPEED;

  const before = runner.y;
  runner.vy += GRAVITY * dt;
  runner.y += runner.vy * dt;
  const x = scroll + runner.screenX;
  const roof = roofAt(x);
  runner.onRoof = false;
  if (roof && runner.y >= roof.top) {
    if (before <= roof.top + LAND_MARGIN) {
      runner.y = roof.top;
      runner.vy = 0;
      runner.onRoof = true;
      runner.jumpsLeft = JUMPS;
    } else {
      knockOut(runner);   // The runner hit the wall of the building.
    }
  }
  const hitVent = roof && roof.vents.some((ventX) => Math.abs(x - (ventX + VENT_WIDTH / 2)) < RUNNER_HALF_WIDTH + VENT_WIDTH / 2 - 1
    && runner.y > roof.top - VENT_HEIGHT + 2);
  if (!runner.out && (hitVent || runner.y > Kit.HEIGHT + RUNNER_HEIGHT)) knockOut(runner);
  runner.meters = Math.floor(scroll / PIXELS_PER_METER);
}

/** Do one step of a run. */
function updateRun(dt) {
  speed = Math.min(MAX_SPEED, speed + SPEED_GAIN * dt);
  scroll += speed * dt;
  buildRoofs();
  runners.forEach((runner) => updateRunner(runner, dt));
  if (runners.every((runner) => runner.out && runner.y > Kit.HEIGHT + 40)) {
    mode = 'over';
    overFor = 0;
    Kit.tune([523, 659, 784, 1047], 0.1);
  }
}

/** Do one step of the game. */
function update(dt) {
  clock += dt;
  fx.update(dt);
  if (mode === 'ready') {
    if (Kit.attract) startRun([true, true]);
    else if (lobby.update(dt)) startRun(lobby.joined);
  } else if (mode === 'run') {
    updateRun(dt);
  } else {
    overFor += dt;
    const pressed = Kit.inputs.some((input) => input.mainPressed);
    if (Kit.attract) {
      if (overFor > DEMO_OVER_SECONDS) startRun([true, true]);
    } else if ((pressed && overFor > OVER_LOCK_SECONDS) || overFor > OVER_IDLE_SECONDS) {
      lobby.reset();
      mode = 'ready';
    }
  }
}

/** Draw a crescent moon: the pixels of one circle that are not in a second circle. */
function crescent(x, y, radius, cutX, cutY, cutRadius, color) {
  ctx.fillStyle = color;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const inMoon = dx * dx + dy * dy <= (radius + 0.5) ** 2;
      const inCut = (x + dx - cutX) ** 2 + (y + dy - cutY) ** 2 <= (cutRadius + 0.5) ** 2;
      if (inMoon && !inCut) ctx.fillRect(x + dx, y + dy, 1, 1);
    }
  }
}

/** Draw the sky, the moon, and two layers of far towers that move slowly. */
function drawBackdrop() {
  SKY_BANDS.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, index * 30, Kit.WIDTH, 30);
  });
  // Small and at the right edge: clear of the title, the instructions and the scores.
  crescent(300, 58, 12, 295, 55, 10, '#d8fff0');
  skyline.forEach((layer) => {
    ctx.fillStyle = layer.color;
    const span = layer.towers.length * 30;
    layer.towers.forEach((tower) => {
      const x = ((tower.x - scroll * layer.depth) % span + span) % span - 30;
      ctx.fillRect(Math.round(x), Kit.HEIGHT - tower.height - 30, tower.width, tower.height + 30);
    });
  });
}

/** Draw the roofs with their windows and vents. */
function drawRoofs() {
  for (const roof of roofs) {
    const left = Math.round(roof.x - scroll);
    ctx.fillStyle = '#041016';
    ctx.fillRect(left, roof.top, roof.width, Kit.HEIGHT - roof.top);
    ctx.fillStyle = '#4be3a0';
    ctx.fillRect(left, roof.top, roof.width, 2);
    for (let column = 0; column * 10 + 12 < roof.width; column++) {
      for (let row = 0; roof.top + 8 + row * 10 < Kit.HEIGHT; row++) {
        const lit = (roof.seed * 31 + column * 17 + row * 7) % 5;
        if (lit > 1) continue;
        ctx.fillStyle = lit === 0 ? '#ffd86b' : '#2f7f86';
        ctx.fillRect(left + 6 + column * 10, roof.top + 8 + row * 10, 4, 5);
      }
    }
    roof.vents.forEach((ventX) => {
      const x = Math.round(ventX - scroll);
      ctx.fillStyle = '#ff5a7a';
      ctx.fillRect(x, roof.top - VENT_HEIGHT, VENT_WIDTH, VENT_HEIGHT);
      ctx.fillStyle = '#7a1f38';
      ctx.fillRect(x + 1, roof.top - VENT_HEIGHT + 2, VENT_WIDTH - 2, 2);
      ctx.fillRect(x + 1, roof.top - VENT_HEIGHT + 7, VENT_WIDTH - 2, 2);
    });
  }
}

/** Draw the runners. */
function drawRunners() {
  for (const runner of runners) {
    const frame = runner.onRoof ? RUN_FRAMES[Math.floor(clock * 12) % 2] : JUMP_FRAME;
    const palette = { h: PLAYER_COLORS[runner.index], c: PLAYER_COLORS[runner.index], s: '#ffd9b0', k: '#10102a', d: '#e8f4ff' };
    Kit.sprite(ctx, frame, palette, runner.screenX - 4 * SPRITE_SCALE, runner.y - RUNNER_HEIGHT, SPRITE_SCALE);
  }
}

/** Draw how far each runner is. */
function drawHud() {
  runners.forEach((runner) => {
    const right = runner.index === 1;
    Kit.text(ctx, `P${runner.index + 1} ${runner.meters}M`, right ? Kit.WIDTH - 8 : 8, 6,
      { color: runner.out ? '#5d7a80' : PLAYER_COLORS[runner.index], scale: 2, align: right ? 'right' : 'left', shadow: '#000' });
  });
}

/** Draw the ready screen: the name, how to play, and the lobby. */
function drawReady() {
  const bob = Math.round(Math.sin(clock * 2.5) * 2);
  Kit.text(ctx, 'ROOFTOP DASH', Kit.WIDTH / 2, 14 + bob, { color: '#4be3a0', scale: 3, align: 'center', shadow: '#0b4a3c' });
  Kit.controlRow(ctx, 47, [{ buttons: [Kit.BUTTON.main], text: 'JUMP', color: '#d8fff0' }]);
  const lines = ['HOLD LONGER TO JUMP HIGHER', 'IN THE AIR, YOU CAN JUMP ONE MORE TIME', 'DO NOT FALL. DO NOT HIT THE RED VENTS'];
  lines.forEach((line, index) => {
    Kit.text(ctx, line, Kit.WIDTH / 2, 81 + index * 11, { color: '#d8fff0', align: 'center', shadow: '#000' });
  });
  Kit.drawLobby(ctx, lobby, 115);
}

/** Draw the end of a run: the winner, or how far one runner went. */
function drawOver() {
  const best = Math.max(...runners.map((runner) => runner.meters));
  const winners = runners.filter((runner) => runner.meters === best);
  let line = `${best} METERS`;
  let color = '#4be3a0';
  if (runners.length > 1 && winners.length > 1) line = 'DRAW!';
  else if (runners.length > 1) { line = `P${winners[0].index + 1} WINS!`; color = PLAYER_COLORS[winners[0].index]; }
  Kit.text(ctx, line, Kit.WIDTH / 2, 56, { color, scale: 4, align: 'center', shadow: '#000' });
  if (!Kit.attract && overFor > OVER_LOCK_SECONDS && Math.floor(clock * 2.5) % 2 === 0) {
    Kit.control(ctx, Kit.WIDTH / 2, 96, { buttons: [Kit.BUTTON.main], text: 'RUN AGAIN', align: 'center' });
  }
}

/** Draw one frame. */
function draw() {
  ctx.save();
  ctx.translate(...fx.offset());
  drawBackdrop();
  if (mode !== 'ready') {
    drawRoofs();
    drawRunners();
  }
  fx.draw(ctx);
  ctx.restore();
  if (mode === 'ready') drawReady();
  else drawHud();
  if (mode === 'over') drawOver();
}

Kit.run(update, draw);
