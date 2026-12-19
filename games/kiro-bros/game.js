// Kiro Bros: a two-player platform fighter with Kiro for its theme. Each
// player picks one of four fighters, then the two fight on a stage: damage
// percent makes every hit send the other farther, and the first to lose three
// stocks (by leaving the blast zones) loses. The rules are in fighter.js and
// physics.js and run without a page; this file is the screens, the sound and
// the effects around them.
//
// Modes: title -> select -> intro (READY, FIGHT) -> fight -> over (the result,
// then a rematch or back to the select). The world moves in the kit's fixed
// 60 Hz steps; a hit stops the world for a few steps (hitstop) while the
// effects and the shake go on.

const STEP_SECONDS = Kit.STEP;
const INTRO_READY_STEPS = 60;
const INTRO_STEPS = 90;
const RESULT_DELAY_STEPS = 110;
const RESULT_LOCK_STEPS = 50;
const RESULT_IDLE_STEPS = 60 * 40;
const SELECT_START_STEPS = 30;
const HEAVY_HIT = 70;               // Knockback from which a hit is heavy: its own sound and a shake.

const ctx = Kit.screen();
const fx = Kit.effects();

let mode = 'title';                 // title | select | intro | fight | over
let world = null;
let time = 0;                       // Seconds since the page started.
let modeSteps = 0;                  // Steps in the current mode.
let sel = { cursor: [0, 1], locked: [false, false], stage: 0 };
let stats = { kos: [0, 0], taken: [0, 0] };
let matchChars = [0, 1];

function setMode(next) {
  mode = next;
  modeSteps = 0;
}

/** Start a fight with the roster indexes in `matchChars` on the stage in `sel`. */
function startMatch() {
  const chars = matchChars.map((i) => KB.ROSTER[i]);
  world = KB.createWorld(KB.STAGES[sel.stage], chars, [false, matchChars[0] === matchChars[1]]);
  world.fighters.forEach((f) => { f.sq = Kit.feel.squash(); Kit.feel.mark(f); });
  stats = { kos: [0, 0], taken: [0, 0] };
  fx.clear();
  Kit.music.intensity(0);
  Kit.music.play('fight');
  Kit.sound.play('count');
  setMode('intro');
}

function pan(x) {
  return Math.max(-0.7, Math.min(0.7, (x / Kit.WIDTH - 0.5) * 1.2));
}

/** Turn one event of the world into sound and effects. */
function handle(ev) {
  const f = world.fighters[ev.index];
  const color = ev.index === undefined ? '#fff' : KB.SPRITES[f.char.id].color;
  const at = { pan: pan(ev.x) };
  switch (ev.type) {
    case 'swing': Kit.sound.play(ev.sfx, { ...at, pitch: ev.sfx === 'swing' ? ev.pitch : 0 }); break;
    case 'jump':
      Kit.sound.play('jump', { ...at, pitch: 2 * ev.index });
      f.sq.hit(-0.25);
      fx.burst(ev.x, ev.y, '#d9d4e6', 4, 30);
      break;
    case 'djump':
      Kit.sound.play('jump', { ...at, pitch: 7 + 2 * ev.index });
      f.sq.hit(-0.3);
      fx.burst(ev.x, ev.y - 4, color, 8, 40);
      break;
    case 'land':
      Kit.sound.play('land', at);
      f.sq.hit(Math.min(0.35, 0.1 + ev.speed * 0.08));
      fx.burst(ev.x, ev.y, '#d9d4e6', 3, 25);
      break;
    case 'hit': {
      const heavy = ev.kb >= HEAVY_HIT;
      Kit.sound.play(heavy ? 'smash' : 'hit', { ...at, pitch: Math.round(Math.min(6, ev.percent / 40)) });
      fx.burst(ev.x, ev.y - 9, '#fff', heavy ? 14 : 7, heavy ? 110 : 70);
      fx.shake(Math.min(4, 1 + ev.kb / 40));
      if (heavy) fx.flash('#ffffff', 0.06);
      stats.taken[ev.index] += ev.dmg;
      f.sq.hit(0.3);
      break;
    }
    case 'block': Kit.sound.play('block', at); fx.burst(ev.x, ev.y - 9, Kit.playerColor(ev.index + 1), 6, 50); break;
    case 'shieldbreak': Kit.sound.play('shieldbreak', at); fx.shake(3); fx.burst(ev.x, ev.y - 9, Kit.playerColor(ev.index + 1), 20, 90); break;
    case 'ko': {
      Kit.sound.play('ko', at);
      fx.burst(ev.edgeX, ev.edgeY, color, 40, 150);
      fx.shake(4);
      fx.flash('#ffffff', 0.12);
      fx.pop('KO!', Math.max(20, Math.min(Kit.WIDTH - 20, ev.edgeX)), Math.max(14, Math.min(Kit.HEIGHT - 30, ev.edgeY)), '#ffcf3f', { scale: 2 });
      if (ev.by >= 0 && ev.by !== ev.index) stats.kos[ev.by] += 1;
      break;
    }
    case 'respawn': Kit.sound.play('respawn', at); f.lastX = f.x; f.lastY = f.y; fx.burst(ev.x, ev.y, color, 12, 60); break;
    case 'ledge': Kit.sound.play('ledge', at); f.lastX = f.x; f.lastY = f.y; break;
    case 'roll': Kit.sound.play('roll', at); break;
    case 'fastfall': fx.burst(ev.x, ev.y - 6, '#d9d4e6', 2, 20); break;
    case 'tech': Kit.sound.play('ledge', at); break;
    case 'bounce': Kit.sound.play('land', at); break;
    case 'boom': Kit.sound.play('boom', at); fx.shake(3); fx.burst(ev.x, ev.y, '#ffcf7a', 16, 100); break;
    case 'over': Kit.music.play('win'); setMode('over'); break;
    default: break;
  }
}

function updateTitle(pads) {
  if (Kit.music.playing !== 'menu') Kit.music.play('menu');
  if (pads.some((p) => p.pressed.attack)) {
    Kit.sound.play('confirm');
    setMode('select');
  }
}

function updateSelect(pads) {
  if (Kit.music.playing !== 'menu') Kit.music.play('menu');
  const count = KB.ROSTER.length;
  pads.forEach((p, i) => {
    if (sel.locked[i]) {
      if (p.pressed.shield) { sel.locked[i] = false; Kit.sound.play('cancel'); }
      return;
    }
    const flick = p.x !== 0 && p.x !== sel.lastX[i];
    sel.lastX[i] = p.x;
    if (flick) {
      sel.cursor[i] = (sel.cursor[i] + p.x + count) % count;
      Kit.sound.play('move', { pitch: i * 2 });
    }
    if (p.pressed.attack) { sel.locked[i] = true; Kit.sound.play('confirm', { pitch: i * 2 }); }
    if (p.pressed.special) {
      sel.stage = (sel.stage + 1) % KB.STAGES.length;
      Kit.sound.play('move', { pitch: 7 });
    }
    if (p.pressed.shield && modeSteps > 30) { sel.locked = [false, false]; setMode('title'); }
  });
  if (sel.locked.every(Boolean)) {
    sel.startIn = (sel.startIn ?? SELECT_START_STEPS) - 1;
    if (sel.startIn <= 0) {
      matchChars = [...sel.cursor];
      startMatch();
    }
  } else {
    sel.startIn = undefined;
  }
}

function updateFight(pads) {
  world.fighters.forEach((f) => Kit.feel.mark(f));
  KB.stepWorld(world, pads);
  world.fighters.forEach((f) => f.sq.update(STEP_SECONDS));
  world.events.forEach(handle);
  world.fighters.forEach((f) => {
    if (f.state === 'hitstun' && world.freeze === 0 && Math.hypot(f.vx, f.vy) > 1.5 && f.t % 2 === 0) fx.burst(f.x, f.y - 9, '#fff', 2, 30);
  });
  const last = world.fighters.some((f) => f.stocks === 1 && f.state !== 'dead');
  Kit.music.intensity(last ? 1 : 0);
}

function updateIntro() {
  if (modeSteps === INTRO_READY_STEPS) Kit.sound.play('go');
  if (modeSteps >= INTRO_STEPS) setMode('fight');
}

function updateOver(pads) {
  KB.stepWorld(world, [KB.neutralInput(), KB.neutralInput()]);
  world.fighters.forEach((f) => f.sq.update(STEP_SECONDS));
  world.events.forEach(handle);
  if (modeSteps < RESULT_DELAY_STEPS + RESULT_LOCK_STEPS) return;
  if (pads.some((p) => p.pressed.attack)) { Kit.sound.play('confirm'); startMatch(); }
  else if (pads.some((p) => p.pressed.shield) || modeSteps > RESULT_IDLE_STEPS) {
    sel.locked = [false, false];
    sel.startIn = undefined;
    Kit.sound.play('cancel');
    setMode('select');
  }
}

function update(dt) {
  time += dt;
  modeSteps += 1;
  const pads = [KB.input.read(0), KB.input.read(1)];
  fx.update(dt);
  if (!sel.lastX) sel.lastX = [0, 0];
  if (mode === 'title') updateTitle(pads);
  else if (mode === 'select') updateSelect(pads);
  else if (mode === 'intro') updateIntro();
  else if (mode === 'fight') updateFight(pads);
  else if (mode === 'over') updateOver(pads);
}

function drawFight(alpha) {
  const offset = fx.offset();
  ctx.save();
  ctx.translate(offset[0], offset[1]);
  KB.render.background(ctx, time);
  KB.render.stage(ctx, world.stage, world);
  world.projectiles.forEach((p) => KB.render.projectile(ctx, p, world));
  world.fighters.forEach((f) => KB.render.fighter(ctx, f, alpha, time));
  fx.draw(ctx);
  ctx.restore();
  KB.render.offscreen(ctx, world);
  KB.render.hud(ctx, world);
}

function draw(alpha) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  if (mode === 'title') {
    KB.screens.title(ctx, time);
  } else if (mode === 'select') {
    KB.screens.select(ctx, sel, time);
  } else {
    drawFight(alpha);
    if (mode === 'intro') {
      if (modeSteps < INTRO_READY_STEPS) KB.screens.banner(ctx, 'READY', '#ffffff');
      else KB.screens.banner(ctx, 'FIGHT!', '#ffcf3f');
    }
    if (mode === 'over') {
      if (modeSteps < RESULT_DELAY_STEPS) KB.screens.banner(ctx, 'GAME!', '#ffcf3f');
      else KB.screens.result(ctx, world, stats, time);
    }
  }
}

Kit.run(update, draw);
