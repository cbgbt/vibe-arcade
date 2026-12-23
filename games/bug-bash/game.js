// Bug Bash: a fixed shooter. Ghosty (Player 1) and Hook (Player 2) move
// left and right along the bottom and fire up at the bugs of a sprint: they
// fly in, settle in a formation, then dive and shoot. A hallucination can
// hijack a ship with its beam; shoot it while it dives and the ship comes
// back as a subagent that fights beside you. Every fourth sprint, from the
// third, is a hackathon: the bugs fly through and do not shoot.
//
// rules.js moves the world and tells the events of each step; bot.js plays
// the demo; sprites.js has the art; this file draws, plays the sounds
// (sound.js) and runs the screens: ready (the lobby), play and over.

const ART = BugBash.ART;
const RULES = BugBash;
const { FIELD, SHIP } = RULES;
const PLAYER_COLORS = [Kit.playerColor(1), Kit.playerColor(2)];
const SHOT_PITCH = [0, 3];          // Semitones: Player 2's shots are a little higher, to tell them apart.
const OVER_LOCK_SECONDS = 1.5;
const OVER_IDLE_SECONDS = 30;
const DEMO_OVER_SECONDS = 3;
const DEMO_STAGES = 3;              // The demo plays this many sprints, then starts again.
const BANNER_SECONDS = 2;
const FLAP_SECONDS = 0.4;           // The bugs move their wings this often.
const BEST_KEY = 'bug-bash.best';
const BG = '#05040f';
const PANEL = '#0c0a22';
const EDGE = '#3a2a7a';
const TEXT_LIGHT = '#f2ecff';
const QUIET_TEXT = '#7a74a8';
const ACCENT = '#a36bff';
const ALARM = '#ff4f6d';
const GOOD = '#4be3a0';

const ctx = Kit.screen();
const fx = Kit.effects();
const stop = Kit.feel.hitstop();
const lobby = Kit.lobby(2);
const params = new URLSearchParams(location.search);

let mode = 'ready';     // ready | play | over
let game = null;
let modeTime = 0;
let clock = 0;
let banners = [];       // { text, color, time, scale, y }
let bursts = [];        // Particles in field coordinates.
let best = loadBest();
let botRngs = [];
let showFrameTime = params.has('frametime');
const frameTimes = [];  // ms between frames, the last 120.
const workTimes = [];   // ms of update + draw in a frame.
let lastFrame = null;

const stars = Array.from({ length: 48 }, () => ({
  x: Kit.random(FIELD.left, FIELD.right), y: Kit.random(0, Kit.HEIGHT), speed: Kit.random(6, 26),
  color: ['#3a3470', '#6a64a8', '#a8a2e0', '#4be3a0', '#ff8fd0'][Math.floor(Kit.random(0, 5))], blink: Kit.random(0, 6),
}));

// ------------------------------------------------------------- art

/** Draw `rows` once with `palette` to a small canvas. */
function bake(rows, palette) {
  const canvas = document.createElement('canvas');
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  Kit.sprite(canvas.getContext('2d'), rows, palette, 0, 0, 1);
  return canvas;
}

// Each ship in its player's color (the outline), and hijacked.
const shipArt = ART.SHIPS.map((ship, index) => ({
  normal: bake(ship.rows, { ...ship.palette, O: PLAYER_COLORS[index] }),
  hijacked: bake(ship.rows, ART.HIJACKED),
  icon: bake(ship.rows, { ...ship.palette, O: PLAYER_COLORS[index] }),
}));
const bugArt = Object.fromEntries(Object.entries(ART.BUGS).map(([kind, bug]) => [kind, {
  frames: bug.frames.map((rows) => bake(rows, bug.palette)),
  hurt: bug.hurt ? bug.frames.map((rows) => bake(rows, bug.hurt)) : null,
}]));

/** Draw a baked sprite centered at (x, y), turned to `degrees` (in 16 steps, as the old shooters did; 0 is up). */
function drawTurned(image, x, y, degrees) {
  const step = Math.round(((degrees % 360) + 360) % 360 / 22.5) % 16;
  const px = Math.round(x);
  const py = Math.round(y);
  if (step === 0) {
    ctx.drawImage(image, px - Math.floor(image.width / 2), py - Math.floor(image.height / 2));
    return;
  }
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((step * 22.5 * Math.PI) / 180);
  ctx.drawImage(image, -Math.floor(image.width / 2), -Math.floor(image.height / 2));
  ctx.restore();
}

// ------------------------------------------------------------- the best score

function loadBest() {
  try {
    return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0);
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // A page with no storage forgets the best; the game goes on.
  }
}

// ------------------------------------------------------------- screens

/** Show the ready screen: the lobby and its song. */
function enterReady() {
  mode = 'ready';
  modeTime = 0;
  game = null;
  lobby.reset();
  banners = [];
  bursts = [];
  Kit.music.play('lobby');
}

/** Start a game for each `true` in `playing`. */
function startGame(playing) {
  const seed = Math.floor(Math.random() * 2 ** 31);
  // ?stage=N starts at sprint N, to try a later sprint or the hackathon (stage 3) at once.
  const first = Kit.attract ? 1 : Math.max(1, Math.min(99, Math.floor(Number(params.get('stage'))) || 1));
  game = RULES.createGame({ players: playing, rng: RULES.seeded(seed), stage: first });
  botRngs = playing.map((_, i) => RULES.seeded(seed + 101 + i));
  mode = 'play';
  modeTime = 0;
  banners = [];
  bursts = [];
  fx.clear();
  onEvents(game.events);
}

/** All players are out: show the results and play the end song. */
function enterOver() {
  mode = 'over';
  modeTime = 0;
  const top = Math.max(...game.ships.map((ship) => ship.score));
  if (!Kit.attract && top > best) {
    best = top;
    saveBest(top);
  }
  Kit.music.play('over');
}

// ------------------------------------------------------------- events

/** Show a line of text in the middle of the field for a short time. */
function banner(text, color, options = {}) {
  banners = banners.filter((item) => item.slot !== (options.slot || text));
  banners.push({ text, color, time: options.seconds || BANNER_SECONDS, scale: options.scale || 1, y: options.y || 100, slot: options.slot || text });
}

/** Throw `count` square particles from field position (x, y). */
function burst(x, y, colors, count, speed = 60, life = 0.4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    bursts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + Math.random() * 0.5), color: colors[i % colors.length] });
  }
}

const KILL_COLORS = { bug: ['#b9ff6b', '#46d16a', '#ffffff'], moth: ['#ff4f6d', '#ffd86b', '#ffffff'], boss: ['#a36bff', '#ff8fd0', '#ffffff'] };
const playerName = (index) => (game.ships.filter((ship) => ship.playing).length > 1 ? `P${index + 1} ` : '');

/** Play and show the events of one step, in the step they happen. */
function onEvents(events) {
  for (const event of events) {
    const type = event.type;
    if (type === 'stage') {
      Kit.music.play(event.challenge ? 'hackathon' : 'sprint', { fade: 0.05 });
      if (event.challenge) {
        banner('HACKATHON', GOOD, { scale: 2, y: 82, seconds: 2.2, slot: 'stage' });
        banner('FIX THEM ALL', TEXT_LIGHT, { y: 104, seconds: 2.2, slot: 'stage2' });
      } else {
        banner(`SPRINT ${event.stage}`, ACCENT, { scale: 2, y: 88, seconds: 2.2, slot: 'stage' });
      }
    } else if (type === 'shot') {
      Kit.sound.play('shot', { pitch: SHOT_PITCH[event.player] });
    } else if (type === 'damage') {
      Kit.sound.play('damage');
      burst(event.x, event.y, ['#7af2ff', '#ffffff'], 5, 40, 0.25);
    } else if (type === 'kill') {
      Kit.sound.play(event.kind === 'boss' ? 'killboss' : 'kill');
      burst(event.x, event.y, KILL_COLORS[event.kind], event.kind === 'boss' ? 16 : 10, event.kind === 'boss' ? 80 : 60);
      if (event.points >= 400 || (game.challenge && event.points >= 160)) fx.pop(String(event.points), event.x, event.y - 6, '#ffd86b');
    } else if (type === 'dive') {
      Kit.sound.play('dive');
    } else if (type === 'beam') {
      Kit.sound.play('beam');
    } else if (type === 'captured') {
      stop.start(Kit.feel.FEEL.hitstop.medium);
      fx.shake(2);
      Kit.sound.play('captured');
      banner(`${playerName(event.player)}CONTEXT HIJACKED`, ALARM, { slot: 'p' + event.player, y: 118 });
    } else if (type === 'shipLost' && event.why === 'hit') {
      stop.start(Kit.feel.FEEL.hitstop.heavy);
      fx.shake(3);
      Kit.sound.play('lost');
      burst(event.x, SHIP.y, [PLAYER_COLORS[event.player], '#ffffff', '#ffd86b'], 22, 90, 0.6);
      const ship = game.ships[event.player];
      if (ship.state === 'waiting') banner(`${playerName(event.player)}REVERTED TO CHECKPOINT`, PLAYER_COLORS[event.player], { slot: 'p' + event.player, y: 118 });
    } else if (type === 'playerOut' && game.ships.filter((ship) => ship.playing).length > 1) {
      banner(`P${event.player + 1} BUILD FAILED`, ALARM, { slot: 'p' + event.player, y: 118, seconds: 3 });
    } else if (type === 'halfLost') {
      stop.start(Kit.feel.FEEL.hitstop.medium);
      fx.shake(2);
      Kit.sound.play('lost');
      burst(event.x, SHIP.y, ['#ffffff', '#ffd86b'], 14, 80, 0.5);
      banner('SUBAGENT LOST', QUIET_TEXT, { slot: 'p' + event.player, y: 118 });
    } else if (type === 'freed') {
      Kit.sound.play('freed');
      banner('CONTEXT RESTORED', GOOD, { slot: 'free', y: 118 });
    } else if (type === 'dual') {
      Kit.sound.play('dual');
      banner(`${playerName(event.player)}SUBAGENT ONLINE`, GOOD, { slot: 'free', y: 118 });
    } else if (type === 'captiveLost' || type === 'captiveLeaves') {
      Kit.sound.play('captivelost');
      if (type === 'captiveLost') burst(event.x, event.y, ['#ff3b5c', '#ffffff'], 12, 60);
      banner('CONTEXT LOST', QUIET_TEXT, { slot: 'free', y: 118 });
    } else if (type === 'extraLife') {
      Kit.sound.play('extra');
      fx.pop('+1 SHIP', game.ships[event.player].x, SHIP.y - 20, PLAYER_COLORS[event.player]);
    } else if (type === 'respawn') {
      Kit.sound.play('respawn');
    } else if (type === 'results') {
      if (event.perfect) {
        Kit.sound.play('perfect');
        fx.flash('#a36bff');   // The end of a round: one flash, under the limit of docs/feel.md.
      } else {
        Kit.sound.play('freed');
      }
    } else if (type === 'gameOver') {
      enterOver();
    }
  }
}

// ------------------------------------------------------------- steps

/** The input of each player for this step: from the panel, or from the bot in a demo. */
function inputsOf() {
  return game.ships.map((ship, i) => {
    if (!ship.playing) return { x: 0, fire: false };
    if (Kit.attract) return RULES.bot(game, i, botRngs[i]);
    const input = Kit.inputs[i];
    return { x: input.x, fire: input.mainPressed };
  });
}

/** Mark every moving thing before the step, for smooth drawing. */
function markAll() {
  game.ships.forEach((ship) => Kit.feel.mark(ship));
  game.enemies.forEach((enemy) => Kit.feel.mark(enemy));
  game.shots.forEach((shot) => Kit.feel.mark(shot));
  game.enemyShots.forEach((shot) => Kit.feel.mark(shot));
  if (game.captive) Kit.feel.mark(game.captive);
}

/** After the step: a thing that jumped (an enemy back in at the top, a new ship) draws at its new place. */
function unmarkJumps() {
  for (const body of [...game.ships, ...game.enemies]) {
    if (body.markStep !== undefined && Math.hypot(body.x - body.lastX, body.y - body.lastY) > 30) Kit.feel.mark(body);
  }
}

function updatePlay(dt) {
  markAll();
  const events = RULES.step(game, inputsOf());
  unmarkJumps();
  onEvents(events);
  if (Kit.attract && game.stage > DEMO_STAGES) enterOver();
}

function updateOver() {
  if (game && game.phase !== 'over') {
    // The demo's end: the world goes on behind the end screen.
    markAll();
    RULES.step(game, game.ships.map(() => ({ x: 0, fire: false })));
  }
  const pressed = Kit.inputs.some((input) => input.mainPressed);
  if (Kit.attract) {
    if (modeTime > DEMO_OVER_SECONDS) startGame([true, true]);
  } else if ((pressed && modeTime > OVER_LOCK_SECONDS) || modeTime > OVER_IDLE_SECONDS) {
    Kit.sound.play('select');
    enterReady();
  }
}

/** Do one step of the page. */
function update(dt) {
  clock += dt;
  fx.update(dt);
  for (const p of bursts) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt;
  }
  bursts = bursts.filter((p) => p.life > 0);
  banners.forEach((item) => { item.time -= dt; });
  banners = banners.filter((item) => item.time > 0);
  for (const star of stars) {
    star.y += star.speed * dt;
    if (star.y > Kit.HEIGHT) { star.y -= Kit.HEIGHT; star.x = Kit.random(FIELD.left, FIELD.right); }
  }
  if (stop.update(dt)) return;
  modeTime += dt;
  if (mode === 'ready') {
    if (Kit.attract) startGame([true, true]);
    else if (lobby.update(dt)) startGame(lobby.joined);
  } else if (mode === 'play') {
    updatePlay(dt);
  } else {
    updateOver();
  }
}

// ------------------------------------------------------------- drawing

function drawStars() {
  for (const star of stars) {
    if (Math.floor(clock * 2 + star.blink) % 6 === 0) continue;
    ctx.fillStyle = star.color;
    ctx.fillRect(Math.round(star.x), Math.round(star.y), 1, 1);
  }
}

/** Draw the field, its edges and the side panels. */
function drawFrame() {
  ctx.fillStyle = PANEL;
  ctx.fillRect(-4, -4, Kit.WIDTH + 8, Kit.HEIGHT + 8);
  ctx.fillStyle = BG;
  ctx.fillRect(FIELD.left, -4, FIELD.width, Kit.HEIGHT + 8);
  ctx.fillStyle = EDGE;
  ctx.fillRect(FIELD.left - 1, -4, 1, Kit.HEIGHT + 8);
  ctx.fillRect(FIELD.right, -4, 1, Kit.HEIGHT + 8);
}

/** Draw a beam: bands that widen down to the ships' row and move, as far as it reaches now. */
function drawBeam(enemy, x, y) {
  const reach = RULES.beamReach(enemy);
  if (reach <= 0) return;
  const top = y + 6;
  const bottom = SHIP.y + 9;
  const end = top + (bottom - top) * reach;
  for (let row = top; row < end; row++) {
    const t = (row - top) / (bottom - top);
    const half = Math.round(3 + t * (RULES.BEAM.halfWidth - 3));
    const band = Math.floor((row - clock * 40) / 3) % 3;
    ctx.fillStyle = band === 0 ? 'rgb(163 107 255 / 70%)' : band === 1 ? 'rgb(122 242 255 / 45%)' : 'rgb(255 143 208 / 30%)';
    ctx.fillRect(Math.round(x) - half, Math.round(row), half * 2 + 1, 1);
  }
}

function drawEnemies(alpha) {
  const frame = Math.floor(clock / FLAP_SECONDS) % 2;
  for (const enemy of game.enemies) {
    const x = Kit.feel.drawX(enemy, alpha);
    const y = Kit.feel.drawY(enemy, alpha);
    if (enemy.state === 'beam') drawBeam(enemy, x, y);
    const art = bugArt[enemy.kind];
    const frames = enemy.kind === 'boss' && enemy.hp < 2 ? art.hurt : art.frames;
    drawTurned(frames[enemy.state === 'form' ? frame : Math.floor(clock * 6) % 2], x, y, enemy.angle + 90);
  }
}

function drawCaptive(alpha) {
  const captive = game.captive;
  if (!captive) return;
  const x = Kit.feel.drawX(captive, alpha);
  const y = Kit.feel.drawY(captive, alpha);
  const art = shipArt[captive.owner];
  const spinning = captive.state === 'pulled' || captive.state === 'freed';
  const angle = spinning ? (captive.spin * 180) / Math.PI : captive.state === 'held' ? 180 : 0;
  drawTurned(captive.state === 'freed' ? art.normal : art.hijacked, x, y, angle);
}

function drawShips(alpha) {
  for (const ship of game.ships) {
    if (ship.state !== 'alive') continue;
    const x = Kit.feel.drawX(ship, alpha);
    if (ship.dual) {
      drawTurned(shipArt[ship.index].normal, x - SHIP.width / 2 * ship.partnerSide, SHIP.y, 0);
      drawTurned(shipArt[ship.partner].normal, x + SHIP.width / 2 * ship.partnerSide, SHIP.y, 0);
    } else {
      drawTurned(shipArt[ship.index].normal, x, SHIP.y, 0);
    }
  }
}

function drawShots(alpha) {
  for (const shot of game.shots) {
    const x = Math.round(Kit.feel.drawX(shot, alpha));
    const y = Math.round(Kit.feel.drawY(shot, alpha));
    ctx.fillStyle = PLAYER_COLORS[shot.owner];
    ctx.fillRect(x - 1, y, 1, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y - 1, 1, 6);
  }
  for (const shot of game.enemyShots) {
    const x = Math.round(Kit.feel.drawX(shot, alpha));
    const y = Math.round(Kit.feel.drawY(shot, alpha));
    ctx.fillStyle = '#ff4f6d';
    ctx.fillRect(x - 1, y - 2, 2, 4);
    ctx.fillStyle = '#ffd86b';
    ctx.fillRect(x, y - 1, 1, 2);
  }
}

function drawBursts() {
  for (const p of bursts) {
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
  }
}

/** Draw a player's side panel: name, score and the ships in reserve. */
function drawPanel(ship, left) {
  const center = left + 30;
  const color = PLAYER_COLORS[ship.index];
  Kit.text(ctx, `P${ship.index + 1}`, center, 16, { color, scale: 2, align: 'center', shadow: '#000' });
  Kit.text(ctx, String(ship.score), center, 34, { color: TEXT_LIGHT, align: 'center', shadow: '#000' });
  if (ship.state === 'out') {
    Kit.text(ctx, 'BUILD', center, 52, { color: ALARM, align: 'center' });
    Kit.text(ctx, 'FAILED', center, 61, { color: ALARM, align: 'center' });
  } else {
    // The ships in reserve, at half size.
    const icons = Math.min(ship.reserve, 3);
    for (let i = 0; i < icons; i++) ctx.drawImage(shipArt[ship.index].icon, center - icons * 8 + 1 + i * 16, 48, 14, 17);
    if (ship.reserve > 3) Kit.text(ctx, `+${ship.reserve - 3}`, center, 68, { color: QUIET_TEXT, align: 'center' });
  }
}

function drawHud() {
  const playing = game.ships.filter((ship) => ship.playing);
  drawPanel(game.ships[0].playing ? game.ships[0] : game.ships[1], 0);
  if (playing.length > 1) drawPanel(game.ships[1], FIELD.right + 1);
  const side = playing.length > 1 ? 0 : FIELD.right + 1;
  Kit.text(ctx, 'HI', side + 30, playing.length > 1 ? 140 : 16, { color: QUIET_TEXT, align: 'center', scale: playing.length > 1 ? 1 : 2 });
  Kit.text(ctx, String(Math.max(best, ...game.ships.map((ship) => ship.score))), side + 30, playing.length > 1 ? 150 : 34, { color: TEXT_LIGHT, align: 'center' });
  const stageSide = playing.length > 1 ? FIELD.right + 1 : FIELD.right + 1;
  Kit.text(ctx, game.challenge ? 'HACK' : 'SPRINT', stageSide + 30, 140, { color: QUIET_TEXT, align: 'center' });
  Kit.text(ctx, String(game.stage), stageSide + 30, 150, { color: ACCENT, align: 'center', scale: 2 });
}

function drawBanners() {
  for (const item of banners) {
    if (item.time < 0.3 && Math.floor(item.time * 20) % 2 === 0) continue;
    Kit.text(ctx, item.text, FIELD.center, item.y, { color: item.color, scale: item.scale, align: 'center', shadow: '#000' });
  }
  if (game.phase === 'results' && game.results) {
    const r = game.results;
    ctx.fillStyle = 'rgb(5 4 15 / 80%)';
    ctx.fillRect(FIELD.left + 10, 60, FIELD.width - 20, 64);
    Kit.text(ctx, 'BUGS FIXED', FIELD.center, 68, { color: TEXT_LIGHT, align: 'center', shadow: '#000' });
    Kit.text(ctx, `${r.hits} / ${RULES.CHALLENGE.enemies}`, FIELD.center, 80, { color: ACCENT, scale: 2, align: 'center', shadow: '#000' });
    if (r.perfect) Kit.text(ctx, 'ZERO BUGS!', FIELD.center, 100, { color: GOOD, scale: 2, align: 'center', shadow: '#000' });
    const bonus = r.bonus.map((value, i) => (game.ships[i].playing ? `${playerName(i)}+${value}` : '')).filter(Boolean).join('  ');
    Kit.text(ctx, `BONUS ${bonus}`, FIELD.center, r.perfect ? 116 : 104, { color: '#ffd86b', align: 'center', shadow: '#000' });
  }
}

/** Draw the ready screen: the name, the bugs and their points, how to play, and the lobby. */
function drawReady() {
  drawStars();
  const bob = Math.round(Math.sin(clock * 2.5) * 1.5);
  Kit.text(ctx, 'BUG BASH', Kit.WIDTH / 2, 8 + bob, { color: ACCENT, scale: 3, align: 'center', shadow: '#2a1060' });
  const rows = [['boss', 'HALLUCINATION', '150', '#a36bff'], ['moth', 'RACE CONDITION', '80', '#ff4f6d'], ['bug', 'SYNTAX BUG', '50', '#46d16a']];
  rows.forEach(([kind, name, points, color], i) => {
    const y = 38 + i * 11;
    const frame = Math.floor(clock / FLAP_SECONDS) % 2;
    drawTurned(bugArt[kind].frames[frame], 104, y, 0);
    Kit.text(ctx, name, 118, y - 3, { color, shadow: '#000' });
    Kit.text(ctx, points, 226, y - 3, { color: TEXT_LIGHT, align: 'right', shadow: '#000' });
  });
  Kit.text(ctx, 'SHOOT A HIJACKER AS IT DIVES TO GET A SUBAGENT', Kit.WIDTH / 2, 70, { color: QUIET_TEXT, align: 'center', shadow: '#000' });
  Kit.controlRow(ctx, 82, [{ stick: 'lr', text: 'MOVE', color: TEXT_LIGHT }, { buttons: [Kit.BUTTON.main], text: 'FIRE', color: TEXT_LIGHT }]);
  Kit.drawLobby(ctx, lobby, 115);
}

/** Draw the end screen: build failed, and each player's shots, hits and hit ratio. */
function drawOver() {
  ctx.fillStyle = 'rgb(5 4 15 / 82%)';
  ctx.fillRect(FIELD.left + 6, 30, FIELD.width - 12, 120);
  const t = Kit.feel.clamp(modeTime / 0.35, 0, 1);
  const y = Math.round(Kit.feel.lerp(26, 38, Kit.feel.ease.outBack(t)));
  Kit.text(ctx, 'BUILD FAILED', FIELD.center, y, { color: ALARM, scale: 2, align: 'center', shadow: '#000' });
  const playing = game.ships.filter((ship) => ship.playing);
  playing.forEach((ship, i) => {
    const x = playing.length > 1 ? FIELD.center + (i === 0 ? -48 : 48) : FIELD.center;
    const s = RULES.stats(ship);
    const color = PLAYER_COLORS[ship.index];
    let row = 62;
    Kit.text(ctx, `P${ship.index + 1}  ${ship.score}`, x, row, { color, align: 'center', shadow: '#000' });
    for (const [label, value] of [['SHOTS', s.shots], ['HITS', s.hits], ['RATIO', `${s.ratio.toFixed(1)}%`]]) {
      row += 12;
      Kit.text(ctx, `${label} ${value}`, x, row, { color: TEXT_LIGHT, align: 'center', shadow: '#000' });
    }
  });
  if (!Kit.attract && modeTime > OVER_LOCK_SECONDS && Math.floor(clock * 2.5) % 2 === 0) {
    Kit.control(ctx, FIELD.center, 120, { buttons: [Kit.BUTTON.main], text: 'AGAIN', align: 'center' });
  }
}

/** Draw the time of each frame and of the work in it (switched on with ?frametime or the ` key). */
function drawFrameTime() {
  if (!showFrameTime || !frameTimes.length) return;
  const avg = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const line = `FRAME ${avg(frameTimes).toFixed(1)} MAX ${Math.max(...frameTimes).toFixed(1)} WORK ${avg(workTimes).toFixed(1)}`;
  ctx.fillStyle = 'rgb(0 0 0 / 70%)';
  ctx.fillRect(Kit.WIDTH - Kit.textWidth(line) - 4, Kit.HEIGHT - 10, Kit.textWidth(line) + 4, 10);
  Kit.text(ctx, line, Kit.WIDTH - 2, Kit.HEIGHT - 8, { color: GOOD, align: 'right' });
}

/** Draw one frame; `alpha` is how far the time is between the last step and the next. */
function draw(alpha) {
  ctx.save();
  ctx.translate(...fx.offset());
  drawFrame();
  if (mode === 'ready') {
    ctx.restore();
    drawReady();
  } else {
    // The world shows only inside the field, as on a portrait screen: a bug that flies wide goes behind the panels.
    ctx.save();
    ctx.beginPath();
    ctx.rect(FIELD.left, -4, FIELD.width, Kit.HEIGHT + 8);
    ctx.clip();
    drawStars();
    drawEnemies(alpha);
    drawCaptive(alpha);
    drawShips(alpha);
    drawShots(alpha);
    drawBursts();
    ctx.restore();
    ctx.restore();
    drawHud();
    drawBanners();
    if (mode === 'over') drawOver();
  }
  fx.draw(ctx);
}

// The frame-time overlay, for a test of speed on the cabinet's computer.
addEventListener('keydown', (event) => {
  if (event.code === 'Backquote') showFrameTime = !showFrameTime;
});

let updateCost = 0;   // ms of the steps since the last frame.

/** Draw a frame and measure it, for the frame-time overlay. */
function timedDraw(alpha) {
  const start = performance.now();
  if (lastFrame !== null) frameTimes.push(start - lastFrame);
  lastFrame = start;
  draw(alpha);
  workTimes.push(performance.now() - start + updateCost);
  updateCost = 0;
  if (frameTimes.length > 120) frameTimes.shift();
  if (workTimes.length > 120) workTimes.shift();
  drawFrameTime();
}

enterReady();
Kit.run((dt) => {
  const start = performance.now();
  update(dt);
  updateCost += performance.now() - start;
}, timedDraw);
