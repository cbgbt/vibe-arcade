// Bug Bash: a fixed shooter. Ghosty (Player 1) and Kiro in black (Player 2) move
// left and right along the bottom and fire up at the bugs of a sprint: they
// fly in, settle in a formation, then dive and shoot. A hallucination can
// capture a ship with its beam; shoot it and the ship comes back as two
// small subagents that fight beside you. Capsules bring power-ups
// (powerups.js). Every fourth sprint, from the
// third, is a hackathon: the bugs fly through and do not shoot.
//
// rules.js moves the world and tells the events of each step; bot.js plays
// the demo; sprites.js has the art; this file draws, plays the sounds
// (sound.js) and runs the screens: ready (the lobby), play and over.

const ART = BugBash.ART;
const FX = BugBash.EFFECTS;
const WORLDS = BugBash.WORLDS;
const RULES = BugBash;
const CONTROLS = BugBash.controls;
const PU = BugBash.POWERUPS;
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

const screenCtx = Kit.screen();
let ctx = screenCtx;   // Swapped to the world layer while the distortable part of the field is drawn (worlds.js).
const fx = Kit.effects();
const stop = Kit.feel.hitstop();
const lobby = Kit.lobby(2);
const LOBBY_SECONDS = 3;            // The kit's time from the last join to the start.
const HINT_SECONDS = 8;
const HINT_CLEAR = 30;              // px each side of a ship: a hit label this near hides its key hints.             // The first sprint's key hints go when a player has moved and fired, or after this.
const IDLE_FIRE_SECONDS = 6;        // A player who has not fired for this long while bugs fly sees the fire key again.
const TIP_SECONDS = 4;
const PAIR_SECONDS = 4;             // The 2-player key screen starts the game by itself after this.
const PAIR_LOCK_SECONDS = 0.5;      // A fire press this soon after choosing 2 players does not skip the key screen.
const params = new URLSearchParams(location.search);

let mode = 'ready';     // ready | play | over
let game = null;
let modeTime = 0;
let clock = 0;
let banners = [];
let labels = [];        // The names of the enemies that hit a ship, by its wreck (notes.js placeLabel).       // { text, color, time, scale, y }
const look = FX.createEffects();   // The attack effects (effects.js), in field coordinates.
const world = WORLDS.createWorld();   // The world effects of a hit (worlds.js).
world.reduced = Boolean(globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const worldLayer = WORLDS.makeLayer(Kit.WIDTH, Kit.HEIGHT);
const preview = params.get('show') === 'effects' && !Kit.attract;   // ?show=effects: the nine world effects in turn.
let best = loadBest();
let botRngs = [];
let showFrameTime = params.has('frametime');
const frameTimes = [];  // ms between frames, the last 120.
const workTimes = [];   // ms of update + draw in a frame.
let lastFrame = null;
let fireKey = [null, null];   // The name of the fire key each player pressed last, to say "the same key starts now".
let learned = [];             // For each player in the first sprint: { moved, fired }.
let idleFire = [0, 0];        // Seconds since each player fired, counted while a sprint is running.
const extraFire = CONTROLS.extraFire();   // The fire keys the kit does not bind as fire (controls.js EXTRA_FIRE).
let keyChoice = null;         // 'solo' or 'pair': a keyboard fire key pressed since the last step.
let pairTime = null;          // Seconds on the 2-player key screen, or null when it is not shown.
// ?show=powerups: a preview to try each power-up on a live field. < and > (the , and . keys) choose one and
// drop its capsule over the ship; moving and firing work as in play. Never in normal play or the demo.
const PU_PREVIEW = !Kit.attract && params.get('show') === 'powerups';
let puIndex = -1;

// On a computer with no gamepad in use, show keys from the first frame, not
// the cabinet's panel. In the kiosk the menu knows what was used last.
if (!Kit.attract && !globalThis.frameElement && !ArcadeKeys.player
    && ![...(navigator.getGamepads ? navigator.getGamepads() : [])].some(Boolean)) ArcadeKeys.useKeyboard(1);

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
/** A 1 px ring around the sprite of `rows`, in `color`, on a canvas 2 px larger each way. */
function ring(rows, color) {
  const h = rows.length;
  const w = rows[0].length;
  const on = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] !== '.';
  const out = [];
  for (let y = -1; y <= h; y++) {
    let line = '';
    for (let x = -1; x <= w; x++) line += !on(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => on(x + dx, y + dy)) ? 'R' : '.';
    out.push(line);
  }
  return bake(out, { R: color });
}

const shipArt = ART.SHIPS.map((ship, index) => ({
  ring: ring(ship.rows, PLAYER_COLORS[index]),
  normal: bake(ship.rows, { ...ship.palette, O: PLAYER_COLORS[index] }),
  hijacked: bake(ship.rows, ART.HIJACKED),
  icon: bake(ship.rows, { ...ship.palette, O: PLAYER_COLORS[index] }),
}));
// The hit effects' copies of each ship: the hallucination's glitch slices, in its purple and pink.
const silhouette = (rows, color) => Object.fromEntries([...new Set(rows.join(''))].filter((c) => c !== '.').map((c) => [c, color]));
ART.SHIPS.forEach((ship, index) => {
  shipArt[index].slice = bake(ship.rows, { ...silhouette(ship.rows, '#a36bff'), E: '#7af2ff' });
  shipArt[index].pink = bake(ship.rows, { ...silhouette(ship.rows, '#ff8fd0'), E: '#a36bff' });   // The hallucination's colors.
});
const puLook = PU.createLook(ctx, bake, PLAYER_COLORS);   // Subagents, capsules, shields, timers (powerups.js).
const bugArt = Object.fromEntries(Object.entries(ART.BUGS).map(([kind, bug]) => [kind, {
  frames: bug.frames.map((rows) => bake(rows, bug.palette)),
  hurt: bug.hurt ? bug.frames.map((rows) => bake(rows, bug.hurt)) : null,
  ghost: bug.frames.map((rows) => bake(rows, silhouette(rows, '#c9a8ff'))),   // The hallucination's ghosts, pale purple.
}]));
const tinyGhosty = bake(ART.SHIPS[0].rows.filter((_, y) => y % 2 === 0).map((row) => [...row].filter((_, x) => x % 2 === 0).join('')), ART.SHIPS[0].palette);
// The source view: each kind as a line of code, in the syntax bug's green.
const codeArt = Object.fromEntries(['bug', 'moth', 'boss'].map((kind, k) => {
  const marks = [[0, 2, 1], [5, 4, 2], [0, 3, 1]][k];   // { ; }, ( / ;, { < }
  const rows = Array.from({ length: 5 }, (_, y) => marks.map((g) => FX.GLYPHS[g][y]).join('.'));
  return [kind, bake(rows, { '#': WORLDS.COLORS.bug.main })];
}));
// The error sweep's falling stars: single characters, not the enemies' lines of code of the source view.
const fallingCode = [2, 4, 3].map((g) => bake(FX.GLYPHS[g], { '#': WORLDS.COLORS.bug.light }));
const WRONG = { bug: 'moth', moth: 'boss', boss: 'bug' };   // The wrong answers: each kind wears another's sprite.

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
  pairTime = null;
  banners = [];
  labels = [];
  look.clear();
  world.clear();
  Kit.music.play('lobby');
  if (PU_PREVIEW) startGame([true, false]);
}

/** Start a game for each `true` in `playing`. */
function startGame(playing) {
  const seed = Math.floor(Math.random() * 2 ** 31);
  // ?stage=N starts at sprint N, to try a later sprint or the hackathon (stage 3) at once.
  const first = Kit.attract ? 1 : Math.max(1, Math.min(99, Math.floor(Number(params.get('stage'))) || 1));
  game = RULES.createGame({ players: playing, rng: RULES.seeded(seed), dropRng: RULES.seeded(seed + 7), stage: first });
  botRngs = playing.map((_, i) => RULES.seeded(seed + 101 + i));
  mode = 'play';
  modeTime = 0;
  learned = playing.map(() => ({ moved: false, fired: false }));
  idleFire = [0, 0];
  banners = [];
  labels = [];
  look.clear();
  world.clear();
  fx.clear();
  if (PU_PREVIEW) {
    game.noDrops = true;
    game.ships[0].reserve = 3;   // Topped up at each loss (onEvents): the preview never ends.
  }
  onEvents(game.events);
}

/** The preview: choose the next power-up (`step` -1 or 1) and drop its capsule over the ship. */
function puChoose(step) {
  const order = PU.ORDER;
  puIndex = (puIndex + step + order.length) % order.length;
  const ship = game.ships[0];
  game.capsule = { x: RULES.shownX(ship), y: 136, kind: order[puIndex] };
  Kit.feel.mark(game.capsule);
}

/** The preview's words, in the right side panel: how to choose, and the chosen one's name and effect. */
function drawPuPreview() {
  if (!PU_PREVIEW || mode !== 'play') return;
  const left = FIELD.right + 1;
  const cx = left + 30;
  Kit.text(ctx, 'TRY', cx, 50, { color: QUIET_TEXT, align: 'center' });
  Kit.text(ctx, '<  >', cx, 59, { color: TEXT_LIGHT, align: 'center' });
  if (puIndex < 0) return;
  const kind = PU.KINDS[PU.ORDER[puIndex]];
  ctx.drawImage(puLook.icons[PU.ORDER[puIndex]], cx - 2, 72);
  Kit.text(ctx, kind.name, cx, 82, { color: kind.color, align: 'center', shadow: '#000' });
  NOTES.lines(kind.line).forEach((line, i) => Kit.text(ctx, line, cx, 94 + i * 8, { color: TEXT_LIGHT, align: 'center', shadow: '#000' }));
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
  banners.push({ text, color, time: options.seconds || BANNER_SECONDS, scale: options.scale || 1, y: options.y || 100, slot: options.slot || text, panel: options.panel ?? -1, priority: options.priority || 0, icon: options.icon, height: options.height });
}

/**
 * Show a message of the fight in player `player`'s side panel, never across the field: there it would cross
 * divers, shots and ships. Only the stage banners and the results, between fights, use the field.
 */
function panelNote(player, text, color, options = {}) {
  banner(text, color, { ...options, panel: player });
}

const NOTES = BugBash.NOTES;   // The layout of the panel notes (notes.js).
const NOTE = NOTES.PRIORITY;

/** The left edge of player `player`'s side panel. */
function panelLeft(player) {
  const two = game.ships.filter((ship) => ship.playing).length > 1;
  return two && player === 1 ? FIELD.right + 1 : 0;
}

/**
 * Say what hit player `player`'s ship: the enemy's name by the wreck at field x `x`, in its color, and HIT BY
 * (or BY, for a capture) with its sprite in the side panel, above the note that follows.
 */
function sayCause(player, kind, x, word = 'HIT BY') {
  if (!(kind in NOTES.NAMES)) return;
  labels = labels.filter((item) => !(item.player === player && item.x === x));
  const tag = game.ships.filter((ship) => ship.playing).length > 1 ? `P${player + 1}` : '';   // Whose ship, in 2 players.
  labels.push({ ...NOTES.placeLabel(labels, kind, x, FIELD, tag), player, x, time: NOTES.LABEL.seconds });
  panelNote(player, word, TEXT_LIGHT, { slot: 'c' + player, priority: NOTE.cause, icon: kind, height: 11 });
}

/** The labels, shaken with the world and clipped to the field. */
function drawLabelsInField() {
  ctx.save();
  ctx.translate(...fx.offset());
  ctx.beginPath();
  ctx.rect(FIELD.left, -4, FIELD.width, Kit.HEIGHT + 8);
  ctx.clip();
  drawLabels();
  ctx.restore();
}

/** Draw the labels by the wrecks. Divers and enemy shots are drawn over them (drawOnTop). */
function drawLabels() {
  for (const item of labels) {
    ctx.globalAlpha = Math.min(1, item.time / NOTES.LABEL.fade);
    if (item.tag) Kit.text(ctx, item.tag, item.left, item.y, { color: PLAYER_COLORS[item.player], shadow: '#000' });
    Kit.text(ctx, item.text, item.left + item.tagWidth, item.y, { color: item.color, shadow: '#000' });
  }
  ctx.globalAlpha = 1;
}

/** Throw square particles from field position (x, y): decoration, fewer when the screen is busy (effects.js). */
const burst = (...args) => look.burst(...args);

// No white or yellow: those are the enemy shots' colors (effects.js SHOT_COLORS).
const KILL_COLORS = { bug: ['#b9ff6b', '#46d16a'], moth: ['#ff4f6d', '#ffb0bd'], boss: ['#a36bff', '#ff8fd0'] };
const SHIP_BURST = ['#cdbcf7', '#7a74a8'];

/** The kind of enemy that attacked in `event`; a shot put in by hand (a test) has none, and counts as a syntax bug's. */
const attacker = (event) => (event.by in FX.KIND_LOOK ? event.by : 'bug');
const playerName = (index) => (game.ships.filter((ship) => ship.playing).length > 1 ? `P${index + 1} ` : '');

/** The soft world effect: a ship is still alive (the lost one is no longer), or the attract demo. */
const worldSoft = () => Kit.attract || game.ships.some((ship) => ship.state === 'alive');

/**
 * The size of the world effect when player `index` loses a subagent and flies on: 'solo' (plainly seen,
 * short) when no other player's ship is flying, as in one player; 'soft' with a partner flying, or the demo.
 */
const subLostLevel = (index) => (Kit.attract || game.ships.some((ship, i) => i !== index && ship.state === 'alive') ? 'soft' : 'solo');

/** Play and show the events of one step, in the step they happen. */
function onEvents(events) {
  for (const event of events) {
    const type = event.type;
    if (type === 'stage') {
      look.clear();
      world.clear();
      labels = [];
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
      burst(event.x, event.y, ['#7af2ff', '#2fb8d1'], 5, 40, 0.25);
    } else if (type === 'kill') {
      Kit.sound.play(event.kind === 'boss' ? 'killboss' : 'kill');
      burst(event.x, event.y, KILL_COLORS[event.kind], event.kind === 'boss' ? 16 : 10, event.kind === 'boss' ? 80 : 60);
      look.kill(event.kind, event.x, event.y);
      if (event.points >= 400 || (game.challenge && event.points >= 160)) fx.pop(String(event.points), event.x, event.y - 6, TEXT_LIGHT);
    } else if (type === 'dive') {
      Kit.sound.play('dive');
    } else if (type === 'enemyShot') {
      Kit.sound.play('shot' + attacker(event));
    } else if (type === 'beam') {
      Kit.sound.play('beam');
    } else if (type === 'captured') {
      stop.start(Kit.feel.FEEL.hitstop.medium);
      fx.shake(FX.LIMITS.shake.captured);
      Kit.sound.play('captured');
      look.captured(event.player, event.x, SHIP.y);
      world.start('boss', { soft: worldSoft(), capture: true });
      // CAPTURED, not lost: the ship is held, and the player can get it back.
      captiveSince = clock;
      // A player whose last ship was taken is out: the panel says BUILD FAILED, and no tip, as that player has
      // no ship left to shoot with (in two players the other one can still free it, and brings the player back).
      if (!event.out) panelNote(event.player, 'CAPTURED', ALARM, { slot: 'p' + event.player, priority: NOTE.capture });
      sayCause(event.player, 'boss', event.x, 'BY');   // Only a hallucination's beam takes a ship.
      // In the field the captive's own label says CAPTURED (drawCaptive): no enemy name over it there.
      labels = labels.filter((item) => !(item.player === event.player && item.x === event.x));
      if (!event.out) captureTip(event.player);
    } else if (type === 'shipLost' && event.why === 'hit') {
      stop.start(Kit.feel.FEEL.hitstop.heavy);
      fx.shake(FX.LIMITS.shake.hit);
      Kit.sound.play('lost' + attacker(event));
      look.hit(attacker(event), event.player, event.x, SHIP.y);
      world.start(attacker(event), { soft: worldSoft() });
      burst(event.x, SHIP.y, [PLAYER_COLORS[event.player], ...SHIP_BURST], 8, 70, 0.5);
      sayCause(event.player, attacker(event), event.x);
      const ship = game.ships[event.player];
      if (ship.state === 'waiting') panelNote(event.player, 'REVERTED TO CHECKPOINT', PLAYER_COLORS[event.player], { slot: 'p' + event.player, priority: NOTE.lost });
    } else if (type === 'playerOut' && game.ships.filter((ship) => ship.playing).length > 1) {
      // The player's side panel shows BUILD FAILED from now on: no message across the fight.
      banners = banners.filter((item) => item.panel !== event.player);
    } else if (type === 'subLost') {
      // A small loss: a small shake, the hit's own sound, sparks in the player's color, and the cause.
      stop.start(Kit.feel.FEEL.hitstop.light);
      fx.shake(FX.LIMITS.shake.half);
      Kit.sound.play('lost' + attacker(event));
      world.start(attacker(event), { level: subLostLevel(event.player) });   // The ship and its other subagent fly on.
      burst(event.x, event.y, [PLAYER_COLORS[event.player], ...SHIP_BURST], 6, 50, 0.35);
      sayCause(event.player, attacker(event), event.x);
      panelNote(event.player, 'SUBAGENT LOST', QUIET_TEXT, { slot: 'p' + event.player, priority: NOTE.lost });
    } else if (type === 'freed') {
      Kit.sound.play('freed');
      // The capture's notes go, the cause (BY and the sprite) too: the panel tells only the rescue now.
      banners = banners.filter((item) => !(item.panel === event.owner && ['tip', 'tip2', 'p' + event.owner, 'c' + event.owner].includes(item.slot)));
      panelNote(event.owner, 'SHIP FREED', GOOD, { slot: 'free', priority: NOTE.news });
    } else if (type === 'subagents') {
      Kit.sound.play('dual');
      burst(event.x, SHIP.y, [PLAYER_COLORS[event.player], GOOD], 10, 40, 0.4);
      panelNote(event.player, event.from === 'freed' ? 'NOW 2 SUBAGENTS' : 'SUBAGENTS', GOOD, { slot: 'free', priority: NOTE.news });
    } else if (type === 'shipBack') {
      Kit.sound.play('extra');
      panelNote(event.player, event.back ? 'BACK IN!' : 'SHIP BACK +1', GOOD, { slot: 'free', priority: NOTE.news });
    } else if (type === 'pickup') {
      const kind = PU.KINDS[event.kind];
      Kit.sound.play('pickup');
      burst(event.x, SHIP.y - 6, [kind.color], 8, 40, 0.35);
      if (event.kind === 'undo') event.cleared.forEach(([x, y]) => burst(x, y, [kind.color], 3, 25, 0.25));
      // The name and what it does, in the player's side panel, never across the fight.
      // The name has a capture's priority for its 3 s, so a full panel (a capture's notes) still says what was taken.
      panelNote(event.player, kind.name, kind.color, { slot: 'pu' + event.player, priority: NOTE.capture, seconds: 3 });
      panelNote(event.player, kind.line, TEXT_LIGHT, { slot: 'pl' + event.player, priority: NOTE.news, seconds: 3 });
    } else if (type === 'powerEnd') {
      Kit.sound.play('expire');
      panelNote(event.player, `${PU.KINDS[event.kind].name} OFF`, QUIET_TEXT, { slot: 'pu' + event.player, priority: NOTE.minor, seconds: 1.5 });
    } else if (type === 'shieldHit') {
      stop.start(Kit.feel.FEEL.hitstop.light);
      Kit.sound.play('shieldhit');
      burst(event.x, SHIP.y, [PU.KINDS.guardrail.color, '#ffffff'], 8, 50, 0.3);
      sayCause(event.player, attacker(event), event.x, 'BLOCKED');
      panelNote(event.player, 'SHIELD USED', QUIET_TEXT, { slot: 'p' + event.player, priority: NOTE.lost });
    } else if (type === 'extraLife') {
      Kit.sound.play('extra');
      fx.pop('+1 SHIP', RULES.shownX(game.ships[event.player]), SHIP.y - 20, PLAYER_COLORS[event.player]);
    } else if (type === 'respawn') {
      if (PU_PREVIEW) game.ships[event.player].reserve = 3;
      look.respawn(event.player);
      labels = labels.filter((item) => item.player !== event.player);   // Gone before the next ship is in.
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
function inputsOf(extra) {
  if (Kit.attract) return game.ships.map((ship, i) => (ship.playing ? RULES.bot(game, i, botRngs[i]) : { x: 0, fire: false }));
  return CONTROLS.shipInputs(Kit.inputs, game.ships.map((ship) => ship.playing), extra, extraFire.heldBy());
}

/** Mark every moving thing before the step, for smooth drawing. */
function markAll() {
  game.ships.forEach((ship) => { Kit.feel.mark(ship); ship.lastShown = RULES.shownX(ship); });
  game.enemies.forEach((enemy) => Kit.feel.mark(enemy));
  game.shots.forEach((shot) => Kit.feel.mark(shot));
  game.enemyShots.forEach((shot) => Kit.feel.mark(shot));
  if (game.captive) Kit.feel.mark(game.captive);
  if (game.capsule) Kit.feel.mark(game.capsule);
  game.ships.forEach((ship) => ship.subs.forEach((sub) => Kit.feel.mark(sub)));
}

/** After the step: a thing that jumped (an enemy back in at the top, a new ship) draws at its new place. */
function unmarkJumps() {
  for (const body of [...game.ships, ...game.enemies]) {
    if (body.markStep !== undefined && Math.hypot(body.x - body.lastX, body.y - body.lastY) > 30) {
      Kit.feel.mark(body);
      if (body.lastShown !== undefined) body.lastShown = RULES.shownX(body);
    }
  }
}

function updatePlay(dt, extra) {
  markAll();
  const inputs = inputsOf(extra);
  inputs.forEach((input, i) => {
    if (input.x) learned[i].moved = true;
    if (input.fire) learned[i].fired = true;
    idleFire[i] = input.fire || game.phase !== 'play' ? 0 : idleFire[i] + dt;
  });
  const events = RULES.step(game, inputs);
  // A shot counts as firing, also one that AUTOPILOT fires while the key is held.
  for (const event of events) if (event.type === 'shot') idleFire[event.player] = 0;
  unmarkJumps();
  onEvents(events);
  if (Kit.attract && game.stage > DEMO_STAGES) enterOver();
}

function updateOver(choice) {
  if (game && game.phase !== 'over') {
    // The demo's end: the world goes on behind the end screen.
    markAll();
    RULES.step(game, game.ships.map(() => ({ x: 0, fire: false })));
  }
  const pressed = Kit.inputs.findIndex((input) => input.mainPressed);
  if (Kit.attract) {
    if (modeTime > DEMO_OVER_SECONDS) startGame([true, true]);
  } else if (choice && modeTime > OVER_LOCK_SECONDS) {
    // Play again on a keyboard: the same two choices as the ready screen.
    enterReady();
    choose(choice);
  } else if (pressed >= 0 && modeTime > OVER_LOCK_SECONDS) {
    // Play again on a gamepad: the player who pressed is in at once, and the other can still join.
    enterReady();
    lobby.joined[pressed] = true;
    lobby.seconds = LOBBY_SECONDS;
    Kit.sound.play('join', { pitch: 2 * pressed });
  } else if (modeTime > OVER_IDLE_SECONDS) {
    enterReady();
  }
}

/** Do one step of the page. */
function update(dt) {
  clock += dt;
  fx.update(dt);
  look.attract = Kit.attract;
  look.update(dt, mode === 'ready' ? null : game);
  banners.forEach((item) => { item.time -= dt; });
  banners = banners.filter((item) => item.time > 0);
  labels.forEach((item) => { item.time -= dt; });
  labels = labels.filter((item) => item.time > 0);
  for (const star of stars) {
    star.y += star.speed * dt;
    if (star.y > Kit.HEIGHT) { star.y -= Kit.HEIGHT; star.x = Kit.random(FIELD.left, FIELD.right); }
  }
  if (preview) { updatePreview(dt); return; }
  world.update(dt, Boolean(game) && game.ships.some((ship) => ship.state === 'alive'));
  if (stop.update(dt)) return;
  modeTime += dt;
  const choice = keyChoice;
  keyChoice = null;
  const extra = extraFire.take();   // Taken in every step, so a press on another screen never fires in play.
  if (mode === 'ready') {
    if (Kit.attract) startGame([true, true]);
    else updateReady(dt, choice, extra);
  } else if (mode === 'play') {
    updatePlay(dt, extra);
  } else {
    updateOver(choice);
  }
}

/**
 * The ready screen. On a keyboard there are two start keys, as on an old
 * cabinet: Space or J starts 1 player at once, and Enter shows the 2-player
 * keys and then starts. A gamepad press uses the kit's lobby: each panel
 * joins its own player, and the game starts a short time after the last join.
 */
function updateReady(dt, choice, extra) {
  if (pairTime !== null) {
    pairTime += dt;
    lobby.seconds = PAIR_SECONDS - pairTime;
    const fire = Kit.inputs.some((input) => input.mainPressed) || extra.includes(true);
    if ((fire && pairTime > PAIR_LOCK_SECONDS) || pairTime >= PAIR_SECONDS) startGame([true, true]);
    return;
  }
  if (choice && !lobby.joined.includes(true)) {
    choose(choice);
    return;
  }
  if (lobby.update(dt)) startGame(lobby.joined);
}

/** Act on a keyboard start key: 'solo' starts 1 player now, 'pair' shows the 2-player keys. */
function choose(choice) {
  lobby.joined[0] = true;
  lobby.joined[1] = choice === 'pair';
  if (choice === 'solo') {
    startGame([true, false]);
    return;
  }
  pairTime = 0;
  lobby.seconds = PAIR_SECONDS;
  Kit.sound.play('join', { pitch: 2 });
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
    // The hallucination's glitch: a few bands jump sideways by a pixel or two.
    const jump = Math.floor(row / 4 + clock * 12) % 7 === 0 ? (Math.floor(clock * 24) % 2 ? 2 : -2) : 0;
    ctx.fillRect(Math.round(x) - half + jump, Math.round(row), half * 2 + 1, 1);
  }
}

/** The frames of an enemy now. */
function enemyFrames(enemy) {
  const art = bugArt[enemy.kind];
  return enemy.kind === 'boss' && enemy.hp < 2 ? art.hurt : art.frames;
}

/** Decoration behind the enemies: the race conditions' double-image trails and the beams. */
function drawBehind(alpha) {
  for (const enemy of game.enemies) {
    for (const image of look.trailImages(enemy)) {
      ctx.globalAlpha = image.alpha;
      drawTurned(enemyFrames(enemy)[0], image.x, image.y, image.angle + 90);
    }
    ctx.globalAlpha = 1;
    if (enemy.state === 'beam') drawBeam(enemy, Kit.feel.drawX(enemy, alpha), Kit.feel.drawY(enemy, alpha));
  }
}

function drawEnemies(alpha, onlyDivers = false) {
  const frame = Math.floor(clock / FLAP_SECONDS) % 2;
  for (const enemy of game.enemies) {
    if (onlyDivers && !RULES.DIVING.has(enemy.state)) continue;
    const x = Kit.feel.drawX(enemy, alpha);
    const y = Kit.feel.drawY(enemy, alpha);
    drawTurned(enemyFrames(enemy)[enemy.state === 'form' ? frame : Math.floor(clock * 6) % 2], x, y, enemy.angle + 90);
  }
}

let captiveSince = -99;   // The clock at the last capture: the label says CAPTURED first, then whose ship it is.

/**
 * The captive: the player's own ship, upright in its own colors, in a blinking cage, with a label: CAPTURED
 * at first, then YOUR SHIP (P1 SHIP or P2 SHIP with two players). A freed ship flies home with no cage.
 */
function drawCaptive(alpha) {
  const captive = game.captive;
  if (!captive) return;
  const x = Math.round(Kit.feel.drawX(captive, alpha));
  const y = Math.round(Kit.feel.drawY(captive, alpha));
  drawTurned(shipArt[captive.owner].normal, x, y, 0);
  const color = PLAYER_COLORS[captive.owner];
  if (captive.state === 'freed') {
    const w = Kit.textWidth('FREED');
    Kit.text(ctx, 'FREED', Kit.feel.clamp(x < FIELD.center ? x + 10 : x - 10 - w, FIELD.left + 2, FIELD.right - 2 - w), y - 3, { color: GOOD, shadow: '#000' });
    return;
  }
  // The cage: a frame and three bars, in the player's color, that keep off the face.
  ctx.fillStyle = color;
  ctx.fillRect(x - 9, y - 10, 19, 1);
  ctx.fillRect(x - 9, y + 9, 19, 1);
  for (const bx of [-9, -5, 5, 9]) ctx.fillRect(x + bx, y - 10, 1, 20);
  const text = clock - captiveSince < 1.5 ? 'CAPTURED' : playerName(captive.owner) ? `P${captive.owner + 1} SHIP` : 'YOUR SHIP';
  // Beside the cage, on the side toward the middle, so it stays in the field and above the formation.
  const w = Kit.textWidth(text);
  const left = x < FIELD.center ? x + 12 : x - 12 - w;
  Kit.text(ctx, text, Kit.feel.clamp(left, FIELD.left + 2, FIELD.right - 2 - w), y - 9, { color: text === 'CAPTURED' ? ALARM : color, shadow: '#000' });
}

/** The capsule, falling. */
function drawCapsule(alpha) {
  if (game.capsule) puLook.drawCapsule(game.capsule.kind, Kit.feel.drawX(game.capsule, alpha), Kit.feel.drawY(game.capsule, alpha), clock);
}

// A ship in its spawn grace (no shot, crash or capture can take it) blinks gently: 2 times a second, between
// full and half brightness, never gone. The blink stops when the grace ends.
const GRACE_BLINK = { perSecond: 2, dim: 0.45 };
// Counted from the end of the grace, so the last part is dim and full brightness comes exactly when it ends.
const graceDim = (ship) => ship.safe > 0 && Math.ceil(ship.safe * GRACE_BLINK.perSecond * 2) % 2 === 1;

function drawShips(alpha) {
  const pair = game.ships.filter((ship) => ship.state === 'alive');
  const stacked = pair.length === 2 && overlapping(pair[0], pair[1], alpha);
  const singles = stacked;
  // Two single ships on top of each other: the one in its spawn grace goes on top (else Player 2), drawn
  // see-through, so the one under it shows; the ring of the one under it is drawn last, over both.
  const top = singles ? (pair.find((ship) => ship.safe > 0 && !pair.every((other) => other.safe > 0)) || pair[1]) : null;
  const order = [...game.ships].sort((a, b) => Number(a === top) - Number(b === top));
  for (const ship of order) {
    if (ship.state !== 'alive') continue;
    ctx.globalAlpha = (graceDim(ship) ? GRACE_BLINK.dim : 1) * (ship === top ? OVERLAP_ALPHA : 1);
    drawShip(ship, alpha);
    ctx.globalAlpha = 1;
  }
  if (!stacked) return;
  // While two ships overlap, each gets a ring in its player's color and a mark of that color above it.
  for (const ship of [...pair].sort((a, b) => Number(b === top) - Number(a === top))) {
    const x = shipDrawX(ship, alpha);
    const image = shipArt[ship.index].ring;
    ctx.drawImage(image, Math.round(x) - Math.floor(image.width / 2), SHIP.y - Math.floor(image.height / 2));
  }
  // The marks never cover each other: closer than MARK_GAP, they stand side by side, left to right as the
  // ships stand (Player 1 left when they are at the same place).
  const [a, b] = [...pair].sort((p, q) => shipDrawX(p, alpha) - shipDrawX(q, alpha) || p.index - q.index);
  const ax = shipDrawX(a, alpha);
  const bx = shipDrawX(b, alpha);
  const mid = (ax + bx) / 2;
  const close = bx - ax < MARK_GAP;
  drawMark(a, Math.round(close ? mid - MARK_GAP / 2 : ax));
  drawMark(b, Math.round(close ? mid + MARK_GAP / 2 : bx));
}

const MARK_GAP = 8;   // px between the middles of the two marks, at the least.

/** A small mark in the player's color above a ship: a down arrow 5 px wide. */
function drawMark(ship, mx) {
  ctx.fillStyle = PLAYER_COLORS[ship.index];
  ctx.fillRect(mx - 2, SHIP.y - 13, 5, 1);
  ctx.fillRect(mx - 1, SHIP.y - 12, 3, 1);
  ctx.fillRect(mx, SHIP.y - 11, 1, 1);
}

const OVERLAP_ALPHA = 0.6;

/** True when the sprites of two ships (or double ships) overlap on the bottom row. */
function overlapping(a, b, alpha) {
  return Math.abs(shipDrawX(a, alpha) - shipDrawX(b, alpha)) < SHIP.width;
}

/**
 * Where a ship is drawn: its shown place from the rules (two single ships close together are shown apart, and
 * are hit where they are shown), between the last step and this one.
 */
function shipDrawX(ship, alpha) {
  const x = RULES.shownX(ship);
  return Kit.feel.drawX({ x, lastX: ship.lastShown ?? x, markStep: ship.markStep }, alpha);
}

function drawShip(ship, alpha) {
  const x = shipDrawX(ship, alpha);
  drawTurned(shipArt[ship.index].normal, x, SHIP.y, 0);
  puLook.drawSubs(ship, (sub) => Kit.feel.drawX(sub, alpha));
  if (ship.shield) puLook.drawShield(x, SHIP.y, clock);
  puLook.drawTimer(ship, x, clock);
}

// A steering shot's last places drawn, for its curved trail (drawing only: the rules never see it).
const steerTrails = new WeakMap();
const STEER_TRAIL = 10;   // Places kept: about 10 frames, 50 px of flight.

/** The fading trail behind a steering shot, so that the curve can be seen at a glance. */
function drawSteerTrail(shot, x, y) {
  let trail = steerTrails.get(shot);
  if (!trail) steerTrails.set(shot, (trail = []));
  const last = trail[trail.length - 1];
  if (!last || last[0] !== x || last[1] !== y) trail.push([x, y]);
  if (trail.length > STEER_TRAIL) trail.shift();
  ctx.fillStyle = PU.KINDS.steering.color;
  const w = shot.small ? 1 : 2;
  for (let i = 0; i < trail.length - 1; i++) {
    const [ax, ay] = trail[i];
    const [bx, by] = trail[i + 1];
    ctx.globalAlpha = 0.3 + 0.6 * (i / trail.length);
    // Fill the gap between two places (a shot climbs 5 px a frame) so the trail is one curved line.
    for (let k = 0; k < 5; k++) ctx.fillRect(Math.round(ax + ((bx - ax) * k) / 5) - (w >> 1), Math.round(ay + ((by - ay) * k) / 5), w, 1);
  }
  ctx.globalAlpha = 1;
}

function drawShots(alpha) {
  for (const shot of game.shots) {
    const x = Math.round(Kit.feel.drawX(shot, alpha));
    const y = Math.round(Kit.feel.drawY(shot, alpha));
    // A subagent's shot is smaller; a shot with a power-up has that power-up's color.
    const kind = shot.steer ? 'steering' : shot.pierce ? 'spec' : null;
    if (shot.steer) drawSteerTrail(shot, x, y);
    ctx.fillStyle = kind ? PU.KINDS[kind].color : PLAYER_COLORS[shot.owner];
    if (shot.small) { ctx.fillRect(x, y, 1, 4); continue; }
    ctx.fillRect(x - 1, y, 1, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y - 1, 1, 6);
  }
  // Each kind's own shape, all in the enemy shots' own color (effects.js), last of all: always on top.
  for (const shot of game.enemyShots) {
    FX.drawShot(ctx, shot.kind, Math.round(Kit.feel.drawX(shot, alpha)), Math.round(Kit.feel.drawY(shot, alpha)), clock);
  }
}

/** Draw the divers and the enemy shots again over the banners, so that no text hides an attack. */
function drawOnTop(alpha) {
  ctx.save();
  ctx.translate(...fx.offset());   // Shaken with the world, as they were drawn under the banners.
  ctx.beginPath();
  ctx.rect(FIELD.left, -4, FIELD.width, Kit.HEIGHT + 8);
  ctx.clip();
  drawEnemies(alpha, true);
  for (const shot of game.enemyShots) {
    FX.drawShot(ctx, shot.kind, Math.round(Kit.feel.drawX(shot, alpha)), Math.round(Kit.feel.drawY(shot, alpha)), clock);
  }
  ctx.restore();
}

/** The boxes of the living ships ([x, y, w, h]), that no decoration covers. */
function shipBoxes(alpha) {
  const boxes = [];
  for (const ship of game.ships) {
    if (ship.state !== 'alive') continue;
    const x = shipDrawX(ship, alpha);
    const left = ship.subs.some((sub) => sub.side < 0) ? PU.SUB.gap + 4 : SHIP.width / 2;
    const right = ship.subs.some((sub) => sub.side > 0) ? PU.SUB.gap + 4 : SHIP.width / 2;
    boxes.push([Math.round(x - left), SHIP.y - 9, Math.round(left + right), 17]);
  }
  return boxes;
}

/** The attack effects (effects.js): the hits and the particles, behind everything that plays, away from the ships. */
function drawEffects(alpha) {
  ctx.save();
  FX.guard(ctx, FIELD, shipBoxes(alpha));
  FX.drawHits(ctx, look, (hit) => ({ image: hit.look === 'glitch' ? shipArt[hit.ship].pink : shipArt[hit.ship].normal, slice: shipArt[hit.ship].slice }));
  FX.drawKills(ctx, look, (kind) => ({ image: bugArt[kind].frames[0], ghost: bugArt[kind].ghost[0] }));
  FX.drawParticles(ctx, look);
  ctx.restore();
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
    // The ships in reserve, at half size: up to 3; with more, 2 and +N beside them on the same row, so the
    // held power-ups (y 69) and the notes (y 78) always have their rows.
    const icons = ship.reserve > 3 ? 2 : ship.reserve;
    const width = icons * 16 - 2 + (ship.reserve > 3 ? 3 + Kit.textWidth(`+${ship.reserve - 2}`) : 0);
    const x0 = center - Math.round(width / 2);
    for (let i = 0; i < icons; i++) ctx.drawImage(shipArt[ship.index].icon, x0 + i * 16, 48, 14, 17);
    if (ship.reserve > 3) Kit.text(ctx, `+${ship.reserve - 2}`, x0 + icons * 16 + 1, 53, { color: QUIET_TEXT });
    puLook.drawHeld(ship, left, 69);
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
  // Small in a 2-player game, as HI is, so Player 2's MOVE and FIRE keys fit under it (drawKeyStrip).
  Kit.text(ctx, String(game.stage), stageSide + 30, 150, { color: ACCENT, align: 'center', scale: playing.length > 1 ? 1 : 2 });
}

/** A small lit key cap (the name in the background color on the player's color), with its top at row y; return its width. */
function smallKey(x, y, label, color) {
  const pad = label.length > 1 ? 1 : 2;
  const w = Kit.textWidth(label) + 2 * pad;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, 9);
  Kit.text(ctx, label, x + pad, y + 1, { color: BG });
  return w;
}

/**
 * At the bottom of the side panels, for the whole game: each player's move keys and MOVE, and under them the
 * fire key and FIRE, in that player's color, under HI and SPRINT. Outside the field: it never
 * covers play. A gamepad or the cabinet shows the panel map instead.
 */
function drawKeyStrip() {
  if (mode !== 'play' || Kit.attract) return;
  const playing = game.ships.filter((ship) => ship.playing);
  const solo = playing.length === 1;
  const y = 168;   // The top of the key caps (9 px): rows 168 to 176.
  const width = NOTES.PANEL.width;
  const row = (left, top, keys, word, color) => {
    const total = keys.reduce((sum, key) => sum + Kit.textWidth(key) + 2 * (key.length > 1 ? 1 : 2) + 2, 0) + Kit.textWidth(word);
    let x = left + Math.round((width - total) / 2);
    for (const key of keys) x += smallKey(x, top, key, color) + 2;
    Kit.text(ctx, word, x, top + 1, { color, shadow: '#000' });
  };
  for (const ship of playing) {
    const left = panelLeft(ship.index);
    const color = PLAYER_COLORS[ship.index];
    if (!onKeyboard()) {
      hintLine(left + width / 2, y + 4, [{ map: { buttons: [Kit.BUTTON.main], player: ship.index + 1 } }, { word: 'FIRE', color }]);
      continue;
    }
    const keys = CONTROLS.keysOf(solo ? 'solo' : ship.index);
    // Fire key and FIRE below; the move keys and MOVE above (in a 2-player game between HI's or SPRINT's number and FIRE).
    row(left, y, [keys.fire], 'FIRE', color);
    row(left, solo ? y - 13 : y - 10, keys.move, 'MOVE', color);
  }
}

function drawBanners() {
  const fading = (item) => item.time < 0.3 && Math.floor(item.time * 20) % 2 === 0;
  for (const item of banners) {
    if (item.panel < 0 && !fading(item)) Kit.text(ctx, item.text, FIELD.center, item.y, { color: item.color, scale: item.scale, align: 'center', shadow: '#000' });
  }
  // The notes of each side panel, laid out by notes.js: the most important stay whole.
  const panels = new Map();
  for (const item of banners) {
    if (item.panel < 0) continue;
    const left = panelLeft(item.panel);
    if (!panels.has(left)) panels.set(left, []);
    panels.get(left).push(item);
  }
  for (const [left, items] of panels) {
    for (const { note, lines, y } of NOTES.layout(items)) {
      if (fading(note)) continue;
      if (note.icon) {
        // HIT BY and the enemy's sprite, on one line in the middle of the panel.
        const image = bugArt[note.icon].frames[0];
        const w = Kit.textWidth(note.text) + 3 + image.width;
        const x = left + Math.round((NOTES.PANEL.width - w) / 2);
        Kit.text(ctx, note.text, x, y + 2, { color: note.color, shadow: '#000' });
        ctx.drawImage(image, x + w - image.width, y + Math.floor((11 - image.height) / 2));
        continue;
      }
      lines.forEach((line, i) => Kit.text(ctx, line, left + NOTES.PANEL.width / 2, y + i * NOTES.PANEL.line, { color: note.color, align: 'center', shadow: '#000' }));
    }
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

// ------------------------------------------------------------- hints

/** True when hints show keys; false for the cabinet's panel map (or a gamepad). */
const onKeyboard = () => Boolean(ArcadeKeys.player) && !Kit.attract;

/** The width of one part of a hint line: { word }, { key } or { map: Kit.control options }. */
function partWidth(part, scale) {
  if (part.word !== undefined) return Kit.textWidth(part.word, scale);
  if (part.key !== undefined) return Kit.textWidth(part.key, scale) + 8 * scale;
  return Kit.MAP_WIDTH * scale;
}

/** Draw a key cap with its middle at row y. `lit` fills it, for the key to press now. */
function drawKey(x, y, label, color, scale = 1, lit = false) {
  const w = partWidth({ key: label }, scale);
  const h = 12 * scale;
  const top = Math.round(y - h / 2);
  ctx.fillStyle = color;
  ctx.fillRect(x, top, w, h);
  if (!lit) {
    ctx.fillStyle = BG;
    ctx.fillRect(x + scale, top + scale, w - 2 * scale, h - 3 * scale);
  }
  Kit.text(ctx, label, x + 4 * scale, top + 2 * scale, { color: lit ? BG : color, scale });
  return w;
}

/** Draw words, keys and panel maps in a row, centered on cx, with their middle at row y. */
function hintLine(cx, y, parts, scale = 1) {
  const gap = 4 * scale;
  const total = parts.reduce((sum, part) => sum + partWidth(part, scale), 0) + gap * (parts.length - 1);
  let x = Math.round(cx - total / 2);
  for (const part of parts) {
    if (part.word !== undefined) Kit.text(ctx, part.word, x, Math.round(y - (7 * scale) / 2), { color: part.color || TEXT_LIGHT, scale, shadow: '#000' });
    else if (part.key !== undefined) drawKey(x, y, part.key, part.color || TEXT_LIGHT, scale, part.lit);
    else Kit.control(ctx, x, Math.round(y - (Kit.MAP_HEIGHT * scale) / 2), { ...part.map, scale });
    x += partWidth(part, scale) + gap;
  }
}

/** The fire key of `who` ('solo', 0 or 1), or its lit panel map. `name` overrides the key name. */
function fireParts(who, color, options = {}) {
  if (onKeyboard()) return [{ key: options.name || CONTROLS.keysOf(who).fire, color, lit: options.lit }];
  return [{ map: { buttons: options.lit === false ? [] : [Kit.BUTTON.main], player: who === 'solo' ? undefined : who + 1 } }];
}

/** The move keys of `who`, or the stick on its panel map. */
function moveParts(who, color) {
  if (onKeyboard()) return CONTROLS.keysOf(who).move.map((key) => ({ key, color }));
  return [{ map: { stick: 'lr', player: who === 'solo' ? undefined : who + 1 } }];
}

/** One line that teaches the move and fire of `who`. */
function controlsLine(y, who, color, label) {
  const lead = label ? [{ word: label, color }] : [];
  hintLine(Kit.WIDTH / 2, y, [...lead, ...moveParts(who, color), { word: 'MOVE', color }, ...fireParts(who, color), { word: 'FIRE', color }]);
}

/** At a capture: say, in plain words, how to get the ship back. */
function captureTip(player) {
  // In the side panel of the player whose ship was taken, under CAPTURED and BY with the hallucination's
  // sprite: never across the fight. One instruction is enough: shots pass through the ship, so any shot at
  // its captor, diving or in the formation, frees it.
  panelNote(player, 'SHOOT', TEXT_LIGHT, { slot: 'tip', seconds: TIP_SECONDS * 2, priority: NOTE.capture, icon: 'boss', height: 11 });
  panelNote(player, 'TO FREE YOUR SHIP', TEXT_LIGHT, { slot: 'tip2', seconds: TIP_SECONDS * 2, priority: NOTE.capture });
}

/** In the first seconds, the move and fire keys beside each ship, until its player has used both. */
function drawFirstHints(alpha) {
  if (mode !== 'play' || Kit.attract) return;
  const solo = game.ships.filter((ship) => ship.playing).length === 1;
  const early = modeTime <= HINT_SECONDS;
  game.ships.forEach((ship, i) => {
    const learnt = learned[i];
    if (!ship.playing || ship.state !== 'alive' || !learnt) return;
    // After the first seconds only the fire key comes back, while a player has not fired for a while.
    const idle = idleFire[i] > IDLE_FIRE_SECONDS && Math.floor(clock * 2) % 2 === 0;
    const done = early ? learnt : { moved: true, fired: !idle };
    if (done.moved && done.fired) return;
    // A hit's name label near this ship has the rows above it: the key boxes give way, so text never mixes.
    const near = Math.round(shipDrawX(ship, alpha));
    if (labels.some((item) => item.right >= near - HINT_CLEAR && item.left <= near + HINT_CLEAR)) return;
    const who = solo ? 'solo' : i;
    const color = PLAYER_COLORS[i];
    const x = Math.round(shipDrawX(ship, alpha));
    const half = SHIP.width / 2 + (ship.subs.length ? PU.SUB.gap - 3 : 0);
    if (!onKeyboard()) {
      Kit.control(ctx, Kit.feel.clamp(x, FIELD.left + 14, FIELD.right - 14), SHIP.y - 28,
        { stick: done.moved ? undefined : 'lr', buttons: done.fired ? [] : [Kit.BUTTON.main], player: i + 1, align: 'center', scale: 1 });
      return;
    }
    const keys = CONTROLS.keysOf(who);
    if (!done.moved) {
      const w = partWidth({ key: keys.move[0] }, 1);
      drawKey(Math.max(FIELD.left + 1, x - half - 3 - w), SHIP.y, keys.move[0], color);
      drawKey(Math.min(FIELD.right - 1 - w, x + half + 3), SHIP.y, keys.move[1], color);
    }
    if (!done.fired) {
      const w = partWidth({ key: keys.fire }, 1);
      drawKey(Kit.feel.clamp(x - Math.round(w / 2), FIELD.left + 1, FIELD.right - 1 - w), SHIP.y - 17, keys.fire, color);
    }
  });
}

/** Draw the ready screen: the name, then one obvious first action. Before a join: the bugs and their
 * points, and "1 PLAYER" with its key. After it: the time to the start, the key that starts now, and how
 * a second player joins. */
function drawReady() {
  drawStars();
  const bob = Math.round(Math.sin(clock * 2.5) * 1.5);
  Kit.text(ctx, 'BUG BASH', Kit.WIDTH / 2, 8 + bob, { color: ACCENT, scale: 3, align: 'center', shadow: '#2a1060' });
  const blink = Math.floor(clock * 2.5) % 2 === 0;
  if (pairTime !== null) {
    drawPair(blink);
    return;
  }
  const joined = lobby.joined.map((isIn, i) => (isIn ? i : -1)).filter((i) => i >= 0);
  if (!joined.length) {
    const rows = [['boss', 'HALLUCINATION', '150', '#a36bff'], ['moth', 'RACE CONDITION', '80', '#ff4f6d'], ['bug', 'SYNTAX BUG', '50', '#46d16a']];
    rows.forEach(([kind, name, points, color], i) => {
      const y = 41 + i * 10;  // A clear gap under the title's shadow, and above the 1 PLAYER choice.
      const frame = Math.floor(clock / FLAP_SECONDS) % 2;
      drawTurned(bugArt[kind].frames[frame], 98, y, 0);
      Kit.text(ctx, name, 112, y - 3, { color, shadow: '#000' });
      Kit.text(ctx, `${points} PTS`, 238, y - 3, { color: TEXT_LIGHT, align: 'right', shadow: '#000' });
    });
    hintLine(Kit.WIDTH / 2, 80, [...fireParts('solo', TEXT_LIGHT, { lit: blink }), { word: '1 PLAYER' }], 2);
    controlsLine(102, 'solo', '#c8cce0');
    if (onKeyboard()) hintLine(Kit.WIDTH / 2, 130, [{ key: 'ENTER', color: PLAYER_COLORS[1] }, { word: '2 PLAYERS', color: PLAYER_COLORS[1] }]);
    else hintLine(Kit.WIDTH / 2, 130, [{ word: '2 PLAYERS: BOTH PRESS', color: PLAYER_COLORS[1] }, ...fireParts('solo', TEXT_LIGHT)]);
    return;
  }
  Kit.text(ctx, `${joined.length} PLAYER GAME STARTS IN`, Kit.WIDTH / 2, 36, { color: TEXT_LIGHT, align: 'center', shadow: '#000' });
  Kit.text(ctx, String(Math.max(1, Math.ceil(lobby.seconds))), Kit.WIDTH / 2, 46, { color: ACCENT, scale: 3, align: 'center', shadow: '#2a1060' });
  Kit.text(ctx, 'SEC', Kit.WIDTH / 2 + 12, 60, { color: TEXT_LIGHT, shadow: '#000' });
  if (joined.length === 1) {
    const [i] = joined;
    const other = 1 - i;
    const name = fireKey[i] || CONTROLS.keysOf(i).fire;
    hintLine(Kit.WIDTH / 2, 86, [...fireParts(i, PLAYER_COLORS[i], { name, lit: blink }), { word: 'START NOW' }], 2);
    controlsLine(113, 'solo', '#c8cce0');
    hintLine(Kit.WIDTH / 2, 137, [{ word: 'FRIEND: PRESS', color: PLAYER_COLORS[other] }, ...fireParts(other, PLAYER_COLORS[other]), { word: 'TO JOIN', color: PLAYER_COLORS[other] }]);
  } else {
    const keys = onKeyboard() ? [...fireParts(0, PLAYER_COLORS[0], { lit: blink }), { word: '/' }, ...fireParts(1, PLAYER_COLORS[1], { lit: blink })] : fireParts('solo', TEXT_LIGHT, { lit: blink });
    hintLine(Kit.WIDTH / 2, 86, [...keys, { word: 'START' }], 2);
    controlsLine(112, 0, PLAYER_COLORS[0], 'P1');
    controlsLine(130, 1, PLAYER_COLORS[1], 'P2');
  }
}

/** Draw the 2-player key screen: each player's keys, the time to the start, how to start now or go back. */
function drawPair(blink) {
  Kit.text(ctx, '2 PLAYERS', Kit.WIDTH / 2, 38, { color: TEXT_LIGHT, scale: 2, align: 'center', shadow: '#000' });
  controlsLine(68, 0, PLAYER_COLORS[0], 'P1');
  controlsLine(88, 1, PLAYER_COLORS[1], 'P2');
  Kit.text(ctx, `STARTS IN ${Math.max(1, Math.ceil(lobby.seconds))}`, Kit.WIDTH / 2, 106, { color: ACCENT, scale: 2, align: 'center', shadow: '#2a1060' });
  hintLine(Kit.WIDTH / 2, 136, [{ key: CONTROLS.keysOf(0).fire, color: PLAYER_COLORS[0], lit: blink }, { word: 'OR' },
    { key: CONTROLS.keysOf(1).fire, color: PLAYER_COLORS[1], lit: blink }, { word: 'START NOW' }]);
  hintLine(Kit.WIDTH / 2, 154, [{ key: CONTROLS.BACK_NAME, color: QUIET_TEXT }, { word: 'BACK', color: QUIET_TEXT }]);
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
  if (!Kit.attract && modeTime > OVER_LOCK_SECONDS && onKeyboard()) {
    // The ready screen's two start keys.
    hintLine(FIELD.center, 124, [{ key: CONTROLS.KEYS.solo.fire, lit: Math.floor(clock * 2.5) % 2 === 0 }, { word: '1 PLAYER' }]);
    hintLine(FIELD.center, 140, [{ key: 'ENTER', color: PLAYER_COLORS[1] }, { word: '2 PLAYERS', color: PLAYER_COLORS[1] }]);
  } else if (!Kit.attract && modeTime > OVER_LOCK_SECONDS) {
    // One map per player who played; that player is in at once on the ready screen.
    const keys = playing.length > 1
      ? (onKeyboard() ? [...fireParts(0, PLAYER_COLORS[0]), { word: '/' }, ...fireParts(1, PLAYER_COLORS[1])] : fireParts('solo', TEXT_LIGHT))
      : fireParts(playing[0].index, PLAYER_COLORS[playing[0].index], { name: fireKey[playing[0].index] || CONTROLS.KEYS.solo.fire });
    hintLine(FIELD.center, 132, [...keys, { word: 'PLAY AGAIN' }]);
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
    // Decoration first, at the back; then what plays, at full brightness, with the shots on top.
    if (world.now && game) {
      drawWorld(alpha);
    } else {
      ctx.globalAlpha = FX.LIMITS.starAlpha;
      drawStars();
      ctx.globalAlpha = 1;
      drawBehind(alpha);
      drawEffects(alpha);
      drawEnemies(alpha);
      drawCapsule(alpha);
      drawCaptive(alpha);
      drawShips(alpha);
      drawShots(alpha);
    }
    ctx.restore();
    ctx.restore();
    drawHud();
    drawKeyStrip();
    drawBanners();
    drawFirstHints(alpha);
    drawPuPreview();
    if (mode !== 'ready') drawLabelsInField();
    if (mode === 'play') drawOnTop(alpha);   // No text hides an attack.
    if (mode === 'over') drawOver();
  }
  if (preview) drawPreviewText();
  fx.draw(ctx);
}

// ------------------------------------------------------------- the world effects (worlds.js)

/**
 * What must be drawn undistorted, at its true place and in its own look, on top of a world effect: what can
 * hit a ship, and the ships. Add new things that play (a falling capsule, a small subagent) here.
 */
const UNDISTORTED = [
  (alpha) => drawBehind(alpha),            // Trails of divers and beams.
  (alpha) => drawEnemies(alpha, true),     // Divers.
  (alpha) => drawCapsule(alpha),           // A falling power-up capsule (powerups.js).
  (alpha) => drawCaptive(alpha),
  (alpha) => drawShips(alpha),             // With their subagents, shields and timers (powerups.js).
  (alpha) => drawShots(alpha),             // Enemy shots last: always on top.
];
function drawUndistorted(alpha) {
  for (const part of UNDISTORTED) part(alpha);
}

/** The y of each row of the formation now, top to bottom. */
function formationRows() {
  const ys = new Set();
  for (const enemy of game.enemies) if (enemy.state === 'form') ys.add(Math.round(enemy.y));
  return [...ys].sort((a, b) => a - b);
}

/**
 * A world effect plays: the stars, the wreck and the formation go to a layer, which worlds.js draws back
 * distorted; then what plays is drawn undistorted over it.
 */
function drawWorld(alpha) {
  const info = { rows: formationRows() };
  const layer = worldLayer.ctx;
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.clearRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  ctx = layer;
  try {
    ctx.globalAlpha = FX.LIMITS.starAlpha;
    drawStars();
    ctx.globalAlpha = 1;
    drawEffects(alpha);
    drawFormation(alpha, info);
  } finally {
    ctx = screenCtx;
  }
  WORLDS.drawLayer(ctx, worldLayer.canvas, world, FIELD, info);
  drawUndistorted(alpha);
}

/** The enemies that are not diving, in the look of the world effect now. */
function drawFormation(alpha, info) {
  const frame = Math.floor(clock / FLAP_SECONDS) % 2;
  const v = world.now.variant;
  const a = Math.min(1, world.amount());   // For how see-through: never past fully on.
  const m = world.amount() * world.boost();   // For how far: the full version moves further.
  const still = world.reduced ? 0 : 1;
  const list = game.enemies.filter((enemy) => !RULES.DIVING.has(enemy.state));
  list.forEach((enemy, i) => {
    const x = Kit.feel.drawX(enemy, alpha);
    const y = Kit.feel.drawY(enemy, alpha);
    const f = enemy.state === 'form' ? frame : Math.floor(clock * 6) % 2;
    const angle = enemy.angle + 90;
    if (v === 'ghosts') {
      // Pale, see-through ghosts that sway and bob; the true sprite shows through faintly.
      const sway = Math.sin(world.now.t * 3 + enemy.id * 1.3) * 3 * m * still;
      const bob = Math.sin(world.now.t * 2.2 + enemy.id) * 1.5 * m * still;
      ctx.globalAlpha = 1 - 0.9 * a;
      drawTurned(enemyFrames(enemy)[f], x, y, angle);
      ctx.globalAlpha = 0.7 * a;
      drawTurned(bugArt[enemy.kind].ghost[f], x + sway, y + bob - Math.round(4 * m * still), angle);   // Ghosts float up.
      ctx.globalAlpha = 1;
    } else if ((v === 'wrong' || v === 'source') && WORLDS.stillWrong(world, enemy, i, list.length, info)) {
      if (v === 'source') drawTurned(codeArt[enemy.kind], x, y, 0);
      else drawTurned(i % 4 === 3 ? tinyGhosty : bugArt[WRONG[enemy.kind]].frames[f], x, y, angle);
    } else {
      drawTurned(enemyFrames(enemy)[f], x, y, angle);
    }
  });
  if (v === 'sweep' && !world.reduced) {
    // The stars fall as code characters.
    ctx.globalAlpha = 0.7 * a;
    stars.forEach((star, i) => {
      if (i % 2) return;
      const fall = (star.y + world.now.t * 60 * Math.max(1, m)) % Kit.HEIGHT;
      drawTurned(fallingCode[i % 3], star.x, fall, 0);
    });
    ctx.globalAlpha = 1;
  }
}

// ------------------------------------------------------------- the preview (?show=effects)

// The nine world effects in turn on a field of stage ?stage (default 5). Left and right step, Space
// replays, 2 switches between one player (the full version, no ship alive) and two (the soft version).
const PREVIEW = { pause: 0.6, solo: params.get('players') !== '2', index: Math.max(0, Math.min(8, Number(params.get('effect')) || 0)), wait: 0, hold: params.has('hold') };

function startPreview() {
  const stage = Math.max(1, Math.min(99, Math.floor(Number(params.get('stage'))) || 5));
  game = RULES.createGame({ players: [true, true], rng: RULES.seeded(7), stage });
  botRngs = [RULES.seeded(108), RULES.seeded(109)];
  // Play a realistic field: the bot until the formation is in and a few enemies dive and shoot.
  const keep = () => game.ships.forEach((ship) => { ship.reserve = 9; if (ship.state === 'waiting') ship.respawn = 99; });
  const busy = () => game.enemies.filter((e) => RULES.DIVING.has(e.state)).length >= 2 && game.enemyShots.length >= 3;
  // The bots move but hold their fire, so the formation stays full.
  const still = () => game.ships.map((_, p) => ({ ...RULES.bot(game, p, botRngs[p]), fire: false }));
  for (let i = 0; i < 60 * 30 && !game.settled; i++) { RULES.step(game, still()); keep(); }
  for (let i = 0; i < 60 * 12 && !(i > 60 && busy()); i++) { RULES.step(game, still()); keep(); }
  markAll();
  mode = 'preview';
  banners = [];
  labels = [];
  look.clear();
  previewPlay();
}

function previewPlay() {
  const { kind, variant } = WORLDS.ALL[PREVIEW.index];
  game.ships[0].state = 'alive';
  game.ships[0].x = 120;
  game.ships[1].state = PREVIEW.solo ? 'waiting' : 'alive';
  game.ships[1].x = 200;
  if (PREVIEW.solo) game.ships[0].state = 'waiting';
  world.start(kind, { variant, soft: !PREVIEW.solo });
  look.hit(kind, 0, 120, SHIP.y);
  PREVIEW.wait = 0;
}

function updatePreview(dt) {
  if (mode !== 'preview') startPreview();
  modeTime += dt;
  if (!PREVIEW.hold) world.update(dt, false);
  if (!world.now) {
    PREVIEW.wait += dt;
    if (PREVIEW.wait > PREVIEW.pause) { PREVIEW.index = (PREVIEW.index + 1) % WORLDS.ALL.length; previewPlay(); }
  }
}

function drawPreviewText() {
  const { kind, variant } = WORLDS.ALL[PREVIEW.index];
  const name = (NOTES.NAMES[kind] || NOTES.NAMES.bug).name;
  ctx.fillStyle = PANEL;
  ctx.fillRect(0, 0, FIELD.left - 1, Kit.HEIGHT);
  ctx.fillRect(FIELD.right + 1, 0, Kit.WIDTH - FIELD.right - 1, Kit.HEIGHT);
  const color = WORLDS.COLORS[kind].main;
  const mid = FIELD.left / 2;
  Kit.text(ctx, `${PREVIEW.index + 1} / 9`, mid, 10, { color: QUIET_TEXT, align: 'center' });
  ({ HALLUCINATION: 'HALLU- CINATION' }[name] || name).split(' ').forEach((word, i) => Kit.text(ctx, word, mid, 24 + i * 10, { color, align: 'center', shadow: '#000' }));
  WORLDS.NAMES[variant].split(' ').forEach((word, i) => Kit.text(ctx, word, mid, 52 + i * 10, { color: TEXT_LIGHT, align: 'center', shadow: '#000' }));
  Kit.text(ctx, PREVIEW.solo ? 'FULL' : 'SOFT', mid, 80, { color: GOOD, align: 'center' });
  const right = FIELD.right + 1 + (Kit.WIDTH - FIELD.right - 1) / 2;
  ['< > STEP', 'SPACE', 'REPLAY', '2 FULL', 'OR SOFT'].forEach((line, i) => Kit.text(ctx, line, right, 20 + i * 10, { color: QUIET_TEXT, align: 'center' }));
}

if (preview) {
  addEventListener('keydown', (event) => {
    if (event.code === 'ArrowRight') PREVIEW.index = (PREVIEW.index + 1) % 9;
    else if (event.code === 'ArrowLeft') PREVIEW.index = (PREVIEW.index + 8) % 9;
    else if (event.code === 'Digit2' || event.code === 'Numpad2') PREVIEW.solo = !PREVIEW.solo;
    else if (event.code !== 'Space') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (mode === 'preview') previewPlay();
  }, { capture: true });
  // For the screenshot scripts: show effect i (0-8) at t seconds, full or soft, and hold it there.
  globalThis.bugBashPreview = {
    show(index, t, solo, hold = true) {
      if (mode !== 'preview') startPreview();
      PREVIEW.index = index; PREVIEW.solo = solo; PREVIEW.hold = hold;
      previewPlay();
      world.update(t, false);
    },
    times: () => ({ work: [...workTimes], frame: [...frameTimes] }),
  };
}

// The fire keys that only this game binds (controls.js EXTRA_FIRE), each for the player on its side.
addEventListener('keydown', (event) => {
  if (Kit.attract || event.altKey || event.ctrlKey || event.metaKey) return;
  const player = extraFire.down(event.code, event.repeat);
  if (player < 0 || !CONTROLS.UNBOUND_EXTRA.includes(event.code)) return;
  event.preventDefault();   // No quick find on / in Firefox.
  Kit.sound.unlock();
  ArcadeKeys.useKeyboard(player + 1);
});
addEventListener('keyup', (event) => extraFire.up(event.code));
addEventListener('blur', () => extraFire.clear());

// The frame-time overlay, for a test of speed on the cabinet's computer.
addEventListener('keydown', (event) => {
  if (event.code === 'Backquote') showFrameTime = !showFrameTime;
  const key = ArcadeKeys.binding(event.code);
  if (key?.button === Kit.BUTTON.main && CONTROLS.fireKeyName(event.code)) fireKey[key.player - 1] = CONTROLS.fireKeyName(event.code);
  if (Kit.attract || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  // , and . (the keys under < and >): every arrow, A, D, W and the fire keys move or fire.
  if (PU_PREVIEW && mode === 'play' && ['Comma', 'Period'].includes(event.code)) {
    puChoose(event.code === 'Comma' ? -1 : 1);
    return;
  }
  keyChoice = CONTROLS.startChoice(event.code) || keyChoice;
  // Back from the 2-player key screen, for a wrong pick. (Escape is the kiosk's: it closes the game.)
  if (mode === 'ready' && pairTime !== null && CONTROLS.BACK_CODES.includes(event.code)) {
    pairTime = null;
    lobby.reset();
    Kit.sound.play('select');
  }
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
