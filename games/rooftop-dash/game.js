// Rooftop Dash: the runners go across the roofs of a city at night, faster
// and faster. The main button jumps, a longer hold jumps higher, and a press
// in the air jumps one more time. A runner who falls or hits a red vent is
// out. One or two players on the same roofs; the longest run wins. As a
// demo, two robots run.
//
// course.js moves the world and the runners and tells the events of each
// step; this file draws them, plays their sounds (sound.js) and runs the
// screens: ready (the lobby), count (3, 2, 1 on the beat), run and over.

const SPRITE_SCALE = 2;
const SPRITE_WIDTH = 8;             // Sprite pixels.
const SPRITE_HEIGHT = 9;
const RUNNER_SCREEN_X = [92, 64];   // Where each player's runner is on the screen.
const PLAYER_PITCH = [0, 5];        // Semitones: Player 2's jumps and steps are a fourth higher, to tell them apart.
const STEP_PITCH = [0, 3];          // Semitones of each player's footsteps.
const COUNT_BEATS = 3;              // Beats of the count before the run: 3, 2, 1. The main song starts on the next beat.
const INTENSITY_SPEEDS = [160, 215];     // px/s: the music's layer 1 and layer 2 come in at these speeds.
const TEMPO_GAIN = 0.1;             // The music is this much faster at the top speed of the run (156 to 172 beats a minute).
const MILESTONE_METERS = 100;
const MILESTONE_STEPS = [0, 2, 3, 5, 7, 8, 10, 12];   // Semitones of F# minor: each milestone is one note higher.
const JUMP_STRETCH = -0.25;         // Squash and stretch amounts (docs/sound-and-feel.md, "Feel").
const AIR_JUMP_STRETCH = -0.2;
const LAND_SQUASH = [0.2, 0.4];     // From a soft landing to a landing at the top fall speed.
const LAND_SOUND_SPEED = 90;        // px/s: a landing faster than this makes a sound; a step off a curb does not.
const TUCK_SECONDS = 0.18;          // The runner tucks this long after the air jump.
const OUT_SHAKE = { fall: 3, wall: 3, vent: 4 };   // Game pixels.
const OVER_DECELERATION = 260;      // px/s^2: the city slows to a stop behind the end screen.
const OVER_LOCK_SECONDS = 1.5;
const OVER_IDLE_SECONDS = 30;
const DEMO_OVER_SECONDS = 2.5;
const GO_SECONDS = 0.5;             // "GO!" shows this long after the count.
const ROBOT_GIVE_UP = [15, 35];     // s: a robot stops trying after a random time in this range, so the demo ends.
const READY_DRIFT = 18;             // px/s: the skyline drifts behind the ready screen.
const BEST_KEY = 'rooftop-dash.best';
const PLAYER_COLORS = [Kit.playerColor(1), Kit.playerColor(2)];
const SKY_BANDS = ['#04141c', '#06202a', '#082d38', '#0a3c46', '#0d4d52', '#11615c'];
const ROOF_EDGE = '#4be3a0';
const TEXT_LIGHT = '#d8fff0';
const QUIET_TEXT = '#5d7a80';

// Sprites: h hair, s skin, k eye, c shirt (the player's color), d legs.
const RUN_FRAMES = [
  ['..hhh...', '..ssk...', '..sss...', '.cccccs.', 's.ccc...', '..ccc...', '..d.d...', '.d...d..', '.d....d.'],
  ['..hhh...', '..ssk...', '..sss...', 'scccc...', '..cccs..', '..ccc...', '..dd....', '..dd....', '..d.d...'],
];
const FRAMES = {
  run0: RUN_FRAMES[0],
  run1: RUN_FRAMES[1],
  rise: ['..hhh..s', '..ssk.c.', '..sss.c.', '.ccccc..', 's.ccc...', '..ccc...', '..d.dd..', '.d......', '........'],
  fall: ['s.hhh.s.', 'c.ssk.c.', 'c.sss.c.', '.ccccc..', '..ccc...', '..ccc...', '.d...d..', '.d...d..', '........'],
  tuck: ['........', '..hhh...', '..ssk.s.', '.ccccc..', 's.ccc...', '..cccd..', '..dd.d..', '........', '........'],
};

const ctx = Kit.screen();
const fx = Kit.effects();
const stop = Kit.feel.hitstop();
const lobby = Kit.lobby(2);
const sprites = PLAYER_COLORS.map((color) => makeSprites(color));
const skyline = [0.15, 0.4].map((depth, layer) => ({
  depth,
  color: layer === 0 ? '#0c3a40' : '#082a30',
  towers: Array.from({ length: 24 }, (_, i) => ({ x: i * 30, width: Math.floor(Kit.random(14, 28)), height: Math.floor(Kit.random(20, 60) + layer * 14) })),
}));

let mode = 'ready';     // ready | count | run | over
let world = null;
let runners = [];
let puffs = [];         // Dust, sparks and puffs, in city coordinates.
const camera = { x: 0, y: 0 };   // The city position at the left edge of the screen.
let backdropShift = 0;  // px added to the camera for the far towers, so that they do not jump when a run starts.
let modeTime = 0;       // s in this mode.
let clock = 0;
let musicStarted = false;
let intensity = 0;
let musicTempo = 1;   // The tempo scale of the main song now.
let milestone = 0;
let best = loadBest();
let bestBefore = best;  // The best before this run.
let bestCalled = false;
let overLine = { text: '', color: TEXT_LIGHT, newBest: false };

/** Return the best run in meters that this cabinet remembers, or 0. */
function loadBest() {
  try {
    return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0);
  } catch {
    return 0;
  }
}

/** Remember `meters` as the best run. */
function saveBest(meters) {
  try {
    localStorage.setItem(BEST_KEY, String(meters));
  } catch {
    // A page with no storage forgets the best; the game goes on.
  }
}

/** Draw each frame of the runner once in `color`, to a small canvas. */
function makeSprites(color) {
  const palette = { h: color, c: color, s: '#ffd9b0', k: '#10102a', d: '#e8f4ff' };
  return Object.fromEntries(Object.entries(FRAMES).map(([name, rows]) => {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_WIDTH;
    canvas.height = SPRITE_HEIGHT;
    Kit.sprite(canvas.getContext('2d'), rows, palette, 0, 0, 1);
    return [name, canvas];
  }));
}

// ------------------------------------------------------------- screens

/** Show the ready screen: the lobby and its music. */
function enterReady() {
  mode = 'ready';
  modeTime = 0;
  lobby.reset();
  intensity = 0;
  Kit.music.intensity(0);
  Kit.music.play('lobby');
}

/** Make a new course with one runner for each `true` in `playing`, and start the count. */
function startCount(playing) {
  world = Course.createWorld(Math.random);
  runners = [];
  playing.forEach((isIn, index) => {
    if (!isIn) return;
    const runner = Course.createRunner(index, RUNNER_SCREEN_X[index]);
    runner.squash = Kit.feel.squash();
    runner.tuck = 0;
    runner.giveUpAt = Kit.random(...ROBOT_GIVE_UP);
    runners.push(runner);
  });
  puffs = [];
  backdropShift += camera.x - world.scroll;
  camera.x = world.scroll;
  Kit.feel.mark(camera);              // A jump to a new place: no slide to it.
  fx.clear();
  mode = 'count';
  modeTime = 0;
  musicStarted = false;
  milestone = 0;
  bestBefore = best;
  bestCalled = false;
  intensity = 0;
  musicTempo = 1;
  Kit.music.intensity(0);
  Kit.music.play('countin', { fade: 0.1 });
}

/** The count is over: the runners go. The "go" sound is already on the clock, on this beat. */
function startRun() {
  mode = 'run';
  modeTime = 0;
}

/** All runners are out and gone: show who won and play the end jingle. */
function enterOver() {
  mode = 'over';
  modeTime = 0;
  world.speedGain = 0;
  const top = Math.max(...runners.map((runner) => runner.meters));
  const winners = runners.filter((runner) => runner.meters === top);
  const newBest = !Kit.attract && top > bestBefore;
  if (newBest) {
    best = top;
    saveBest(top);
  }
  let jingle = newBest ? 'win' : 'over';
  overLine = { text: `${top} METERS`, color: ROOF_EDGE, newBest };
  if (runners.length > 1 && winners.length > 1) {
    overLine.text = 'DRAW!';
    jingle = 'over';
  } else if (runners.length > 1) {
    overLine = { text: `P${winners[0].index + 1} WINS!`, color: PLAYER_COLORS[winners[0].index], newBest };
    jingle = 'win';
  }
  Kit.music.play(jingle);
}

// ------------------------------------------------------------- particles

/** Add `count` particles at city position (x, y). `options`: color, speed, up, life, gravity, size, spread. */
function puff(x, y, count, options) {
  const { color, speed = 30, up = 0, life = 0.35, gravity = 0, size = 1, spread = Math.PI * 2, angle = 0 } = options;
  for (let i = 0; i < count; i++) {
    const a = angle + (Math.random() - 0.5) * spread;
    const v = speed * (0.4 + Math.random() * 0.6);
    puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, life: life * (0.6 + Math.random() * 0.4), gravity, size, color });
  }
}

/** Move the particles through one step; they move in a hitstop too. */
function updatePuffs(dt) {
  for (const p of puffs) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.life -= dt;
  }
  puffs = puffs.filter((p) => p.life > 0);
}

// ------------------------------------------------------------- events

/** Play and show one event of a runner, in the step it happens. */
function onEvent(runner, event) {
  const x = world.scroll + runner.screenX;
  const pitch = PLAYER_PITCH[runner.index];
  if (event.type === 'jump') {
    Kit.sound.play('jump', { pitch });
    runner.squash.hit(JUMP_STRETCH);
    puff(x, runner.y, 4, { color: '#7fa8a4', speed: 20, up: 6, angle: Math.PI, spread: 1.2, life: 0.3 });
  } else if (event.type === 'airjump') {
    Kit.sound.play('airjump', { pitch });
    runner.squash.hit(AIR_JUMP_STRETCH);
    runner.tuck = TUCK_SECONDS;
    puff(x, runner.y, 8, { color: TEXT_LIGHT, speed: 45, life: 0.25, spread: Math.PI, angle: Math.PI / 2 });
  } else if (event.type === 'land') {
    const hard = Kit.feel.clamp(event.speed / Course.BODY.maxFall, 0, 1);
    runner.squash.hit(Kit.feel.lerp(LAND_SQUASH[0], LAND_SQUASH[1], hard));
    if (event.speed > LAND_SOUND_SPEED) Kit.sound.play('land', { pitch });
    puff(x, runner.y, 3 + Math.round(hard * 6), { color: '#7fa8a4', speed: 25 + hard * 30, up: 4, angle: -Math.PI / 2, spread: Math.PI * 1.2, life: 0.35, gravity: 60 });
  } else if (event.type === 'step') {
    Kit.sound.play('step', { pitch: STEP_PITCH[runner.index] + (runner.foot % 2) });
  } else if (event.type === 'near') {
    Kit.sound.play('near', { pitch });
    fx.pop('CLOSE!', runner.screenX, runner.y - 26, '#ffd86b');
    puff(x, runner.y + 4, 6, { color: '#ffd86b', speed: 40, life: 0.3 });
  } else if (event.type === 'out') {
    knockOut(runner, event.death, x);
  }
}

/** A runner is out: the world stops for a heavy hitstop with a shake, and the out sound of its kind plays. */
function knockOut(runner, death, x) {
  stop.start(Kit.feel.FEEL.hitstop.heavy);
  fx.shake(OUT_SHAKE[death]);
  if (death === 'vent') {
    Kit.sound.play('vent');
    puff(x + 4, runner.y - 6, 14, { color: '#ffb347', speed: 90, up: 20, life: 0.45, gravity: 200 });
    puff(x + 4, runner.y - 10, 10, { color: '#c8d8d8', speed: 25, up: 30, life: 0.7, size: 2 });
  } else {
    Kit.sound.play('fall');
    puff(x, Math.min(runner.y, Kit.HEIGHT) - 4, 12, { color: PLAYER_COLORS[runner.index], speed: 70, up: 40, life: 0.5, gravity: 220 });
  }
  if (runners.every((other) => other.out)) Kit.music.stop(0.8);
}

/** Play the cues of the whole run: a milestone each 100 m, a new best, and the music's intensity. */
function runCues() {
  const alive = runners.filter((runner) => !runner.out);
  if (!alive.length) return;
  const meters = alive[0].meters;
  const reached = Math.floor(meters / MILESTONE_METERS);
  if (reached > milestone) {
    milestone = reached;
    Kit.sound.play('milestone', { pitch: MILESTONE_STEPS[(reached - 1) % MILESTONE_STEPS.length] });
    fx.pop(`${reached * MILESTONE_METERS}M`, Kit.WIDTH / 2, 30, ROOF_EDGE);
  }
  if (!Kit.attract && !bestCalled && bestBefore > 0 && meters > bestBefore) {
    bestCalled = true;
    Kit.sound.play('best');
    fx.pop('NEW BEST!', Kit.WIDTH / 2, 42, '#ffd86b');
  }
  const level = INTENSITY_SPEEDS.filter((speed) => world.speed >= speed).length;
  if (level !== intensity) {
    intensity = level;
    Kit.music.intensity(level);
  }
  // The music speeds up with the city, in steps of 1 % so that the tempo does not change in each step.
  const speedUp = (world.speed - Course.RUN.startSpeed) / (Course.RUN.maxSpeed - Course.RUN.startSpeed);
  const tempo = 1 + Math.round(TEMPO_GAIN * speedUp * 100) / 100;
  if (tempo !== musicTempo) {
    musicTempo = tempo;
    Kit.music.tempo(tempo);
  }
}

// ------------------------------------------------------------- steps

/** Return the main button of a runner in this step: the player's, or a robot's in a demo. */
function buttonOf(runner) {
  if (!Kit.attract) {
    const input = Kit.inputs[runner.index];
    return { press: input.mainPressed, hold: input.main };
  }
  // A robot that has given up runs on and does not jump: the demo comes to its end.
  if (world.time > runner.giveUpAt) return { press: false, hold: false };
  return Course.robotInput(runner, world);
}

/** Do one step of a run. */
function updateRun(dt) {
  Kit.feel.mark(camera);
  Course.advanceWorld(world, dt);
  camera.x = world.scroll;
  for (const runner of runners) {
    Kit.feel.mark(runner);
    const events = Course.stepRunner(runner, world, buttonOf(runner), dt);
    runner.squash.update(dt);
    runner.tuck = Math.max(0, runner.tuck - dt);
    events.forEach((event) => onEvent(runner, event));
  }
  runCues();
  if (runners.every((runner) => Course.gone(runner))) enterOver();
}

/**
 * Return the beat of the count on the song clock: 0 to COUNT_BEATS while
 * the count-in song plays, then COUNT_BEATS when the main song starts.
 * null before the count-in song starts.
 */
function countBeat() {
  const beat = Kit.music.beat;
  if (beat === null) return null;
  return Kit.music.playing === 'main' ? beat + COUNT_BEATS : beat;
}

/**
 * Do one step of the count: the runners wait. On the last beat of the
 * count, the main song and the "go" sound are put on the clock for the next
 * beat; the run starts when that beat comes.
 */
function updateCount(dt) {
  runners.forEach((runner) => runner.squash.update(dt));
  const beat = countBeat();
  if (beat === null) return;
  if (!musicStarted && beat >= COUNT_BEATS - 1) {
    musicStarted = true;
    Kit.music.play('main', { quantize: 1, fade: 0 });
    Kit.sound.play('go', { quantize: 1 });
  }
  if (musicStarted && beat >= COUNT_BEATS) startRun();
}

/** Do one step of the end screen: the city slows to a stop. */
function updateOver(dt) {
  Kit.feel.mark(camera);
  world.speed = Math.max(0, world.speed - OVER_DECELERATION * dt);
  Course.advanceWorld(world, dt);
  camera.x = world.scroll;
  const pressed = Kit.inputs.some((input) => input.mainPressed);
  if (Kit.attract) {
    if (modeTime > DEMO_OVER_SECONDS) startCount([true, true]);
  } else if ((pressed && modeTime > OVER_LOCK_SECONDS) || modeTime > OVER_IDLE_SECONDS) {
    Kit.sound.play('select');
    enterReady();
  }
}

/** Do one step of the game. */
function update(dt) {
  clock += dt;
  fx.update(dt);                    // The effects and the shake go on in a hitstop.
  if (world) updatePuffs(dt);
  if (stop.update(dt)) return;      // The world is stopped.
  modeTime += dt;
  if (mode === 'ready') {
    Kit.feel.mark(camera);
    camera.x += READY_DRIFT * dt;
    if (Kit.attract) startCount([true, true]);
    else if (lobby.update(dt)) startCount(lobby.joined);
  } else if (mode === 'count') {
    updateCount(dt);
  } else if (mode === 'run') {
    updateRun(dt);
  } else {
    updateOver(dt);
  }
}

// ------------------------------------------------------------- drawing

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

/** Draw the sky, the moon, and two layers of far towers that move slowly. `left` is the camera's whole pixel. */
function drawBackdrop(left) {
  SKY_BANDS.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(-4, index * 30 - 4, Kit.WIDTH + 8, index === SKY_BANDS.length - 1 ? 38 : 30);
  });
  // Small and at the right edge: clear of the title, the instructions and the scores.
  crescent(300, 58, 12, 295, 55, 10, TEXT_LIGHT);
  skyline.forEach((layer) => {
    ctx.fillStyle = layer.color;
    const span = layer.towers.length * 30;
    const shift = Math.round(left * layer.depth);
    layer.towers.forEach((tower) => {
      const x = ((tower.x - shift) % span + span) % span - 30;
      ctx.fillRect(x, Kit.HEIGHT - tower.height - 30, tower.width, tower.height + 34);
    });
  });
}

/** Draw the roofs with their windows and vents. `left` is the camera's whole pixel. */
function drawRoofs(left) {
  for (const roof of world.roofs) {
    const x = roof.x - left;
    if (x > Kit.WIDTH + 4 || x + roof.width < -4) continue;
    ctx.fillStyle = '#041016';
    ctx.fillRect(x, roof.top, roof.width, Kit.HEIGHT - roof.top + 4);
    ctx.fillStyle = ROOF_EDGE;
    ctx.fillRect(x, roof.top, roof.width, 2);
    for (let column = 0; column * 10 + 12 < roof.width; column++) {
      for (let row = 0; roof.top + 8 + row * 10 < Kit.HEIGHT; row++) {
        const lit = (roof.seed * 31 + column * 17 + row * 7) % 5;
        if (lit > 1) continue;
        ctx.fillStyle = lit === 0 ? '#ffd86b' : '#2f7f86';
        ctx.fillRect(x + 6 + column * 10, roof.top + 8 + row * 10, 4, 5);
      }
    }
    const { ventWidth, ventHeight } = Course.ROOF;
    roof.vents.forEach((ventX) => {
      const vx = ventX - left;
      ctx.fillStyle = '#ff5a7a';
      ctx.fillRect(vx, roof.top - ventHeight, ventWidth, ventHeight);
      ctx.fillStyle = '#7a1f38';
      ctx.fillRect(vx + 1, roof.top - ventHeight + 2, ventWidth - 2, 2);
      ctx.fillRect(vx + 1, roof.top - ventHeight + 7, ventWidth - 2, 2);
    });
  }
}

/** Return the name of the sprite frame of a runner now. */
function frameOf(runner) {
  if (runner.out) return 'fall';
  if (runner.onRoof || mode === 'count') return mode === 'count' ? 'run1' : `run${runner.foot % 2}`;
  if (runner.tuck > 0) return 'tuck';
  return runner.vy < 0 ? 'rise' : 'fall';
}

/** Draw the runners, squashed and stretched about their feet, between two steps by `alpha`. */
function drawRunners(alpha) {
  for (const runner of runners) {
    const image = sprites[runner.index][frameOf(runner)];
    const width = Math.round(SPRITE_WIDTH * SPRITE_SCALE * runner.squash.x);
    const height = Math.round(SPRITE_HEIGHT * SPRITE_SCALE * runner.squash.y);
    const x = Math.round(Kit.feel.drawX(runner, alpha) - width / 2);
    const feet = Math.round(Kit.feel.drawY(runner, alpha));
    if (runner.out && runner.death === 'vent') {
      // Thrown by a vent: the runner turns over.
      ctx.save();
      ctx.translate(x, feet - height);
      ctx.scale(1, -1);
      ctx.drawImage(image, 0, -height, width, height);
      ctx.restore();
    } else {
      ctx.drawImage(image, x, feet - height, width, height);
    }
  }
}

/** Draw the particles. `left` is the camera's whole pixel. */
function drawPuffs(left) {
  for (const p of puffs) {
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x - left), Math.round(p.y), p.size, p.size);
  }
}

/** Draw how far each runner is, and the best run. */
function drawHud() {
  runners.forEach((runner) => {
    const right = runner.index === 1;
    Kit.text(ctx, `P${runner.index + 1} ${runner.meters}M`, right ? Kit.WIDTH - 8 : 8, 6,
      { color: runner.out ? QUIET_TEXT : PLAYER_COLORS[runner.index], scale: 2, align: right ? 'right' : 'left', shadow: '#000' });
  });
  if (best > 0 && !Kit.attract) Kit.text(ctx, `BEST ${best}M`, Kit.WIDTH / 2, 10, { color: QUIET_TEXT, align: 'center', shadow: '#000' });
}

/** Draw the count: 3, 2, 1, each with a pop on its beat, then GO! that rises and goes. */
function drawCount() {
  if (mode === 'run') {
    if (modeTime >= GO_SECONDS) return;
    const rise = Math.round(Kit.feel.ease.inQuad(modeTime / GO_SECONDS) * 24);
    Kit.text(ctx, 'GO!', Kit.WIDTH / 2, 60 - rise, { color: ROOF_EDGE, scale: 4, align: 'center', shadow: '#000' });
    return;
  }
  const since = countBeat();
  if (since === null || since < 0) return;
  const beat = Math.min(COUNT_BEATS - 1, Math.floor(since));
  const t = Kit.feel.clamp((since - beat) / 0.5, 0, 1);
  const scale = Math.max(1, Math.round(Kit.feel.lerp(6, 4, Kit.feel.ease.outBack(t))));
  Kit.text(ctx, String(COUNT_BEATS - beat), Kit.WIDTH / 2, 60, { color: TEXT_LIGHT, scale, align: 'center', shadow: '#000' });
}

/** Draw the ready screen: the name, how to play, and the lobby. */
function drawReady() {
  const bob = Math.round(Math.sin(clock * 2.5) * 2);
  Kit.text(ctx, 'ROOFTOP DASH', Kit.WIDTH / 2, 14 + bob, { color: ROOF_EDGE, scale: 3, align: 'center', shadow: '#0b4a3c' });
  Kit.controlRow(ctx, 47, [{ buttons: [Kit.BUTTON.main], text: 'JUMP', color: TEXT_LIGHT }]);
  const lines = ['HOLD LONGER TO JUMP HIGHER', 'IN THE AIR, YOU CAN JUMP ONE MORE TIME', 'DO NOT FALL. DO NOT HIT THE RED VENTS'];
  lines.forEach((line, index) => {
    Kit.text(ctx, line, Kit.WIDTH / 2, 81 + index * 11, { color: TEXT_LIGHT, align: 'center', shadow: '#000' });
  });
  Kit.drawLobby(ctx, lobby, 115);
}

/** Draw the end of a run: the winner, or how far one runner went. */
function drawOver() {
  // A dark band keeps the words readable over the roofs and vents that move behind them.
  ctx.fillStyle = 'rgb(2 10 14 / 72%)';
  ctx.fillRect(0, 34, Kit.WIDTH, 110);
  const t = Kit.feel.clamp(modeTime / 0.35, 0, 1);
  const y = Math.round(Kit.feel.lerp(40, 56, Kit.feel.ease.outBack(t)));
  Kit.text(ctx, overLine.text, Kit.WIDTH / 2, y, { color: overLine.color, scale: 4, align: 'center', shadow: '#000' });
  if (overLine.newBest) Kit.text(ctx, 'NEW BEST!', Kit.WIDTH / 2, y + 34, { color: '#ffd86b', scale: 2, align: 'center', shadow: '#000' });
  if (!Kit.attract && modeTime > OVER_LOCK_SECONDS && Math.floor(clock * 2.5) % 2 === 0) {
    Kit.control(ctx, Kit.WIDTH / 2, 120, { buttons: [Kit.BUTTON.main], text: 'RUN AGAIN', align: 'center' });
  }
}

/** Draw one frame; `alpha` is how far the time is between the last step and the next. */
function draw(alpha) {
  const left = Math.round(Kit.feel.drawX(camera, alpha));
  ctx.save();
  ctx.translate(...fx.offset());
  drawBackdrop(left + Math.round(backdropShift));
  if (mode !== 'ready') {
    drawRoofs(left);
    drawPuffs(left);
    drawRunners(alpha);
  }
  ctx.restore();
  fx.draw(ctx);                       // Words that float up do not shake.
  if (mode === 'ready') drawReady();
  else drawHud();
  if (mode === 'count' || mode === 'run') drawCount();
  if (mode === 'over') drawOver();
}

enterReady();
Kit.run(update, draw);
