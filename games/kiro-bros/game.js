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
const SCALE = KB.vfx.SCALE;         // The canvas is this many times the game size, so that motion is smooth at a third of a pixel.
ctx.canvas.width = Kit.WIDTH * SCALE;
ctx.canvas.height = Kit.HEIGHT * SCALE;
ctx.imageSmoothingEnabled = false;
const fx = Kit.effects();

let mode = 'title';                 // title | select | intro | fight | over
let world = null;
let time = 0;                       // Seconds since the page started.
let modeSteps = 0;                  // Steps in the current mode.
let sel = { cursor: [0, 1], locked: [false, false], stage: 0 };
let stats = { kos: [0, 0], taken: [0, 0] };
let matchChars = [0, 1];
const cam = { x: 0, y: 0, px: 0, py: 0 };   // The eased pan of the world toward the fighters, and its last step.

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
  KB.vfx.clear();
  cam.x = cam.y = cam.px = cam.py = 0;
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
      KB.vfx.puff(ev.x, ev.y, -1, 2);
      KB.vfx.puff(ev.x, ev.y, 1, 2);
      break;
    case 'djump':
      Kit.sound.play('jump', { ...at, pitch: 7 + 2 * ev.index });
      f.sq.hit(-0.3);
      KB.vfx.ring(ev.x, ev.y - 2, color, 15, 18);
      KB.vfx.ring(ev.x, ev.y - 2, '#ffffff', 9, 12);
      KB.vfx.puff(ev.x, ev.y, 0, 3, color);
      break;
    case 'land':
      Kit.sound.play('land', at);
      f.sq.hit(Math.min(0.35, 0.1 + ev.speed * 0.08));
      KB.vfx.puff(ev.x, ev.y, -1, 2 + Math.round(ev.speed));
      KB.vfx.puff(ev.x, ev.y, 1, 2 + Math.round(ev.speed));
      break;
    case 'hit': {
      const heavy = ev.kb >= HEAVY_HIT;
      Kit.sound.play(heavy ? 'smash' : 'hit', { ...at, pitch: Math.round(Math.min(6, ev.percent / 40)) });
      KB.vfx.spark(ev.x, ev.y - 9, ev.ux, ev.uy, Math.min(0.8, ev.kb / 140));
      cam.x += ev.ux * Math.min(7, ev.kb / 16);
      cam.y += ev.uy * Math.min(5, ev.kb / 24);
      fx.burst(ev.x, ev.y - 9, '#fff', heavy ? 10 : 4, heavy ? 110 : 60);
      fx.shake(Math.min(4, 1 + ev.kb / 40));
      if (heavy) fx.flash('#ffffff', 0.06);
      stats.taken[ev.index] += ev.dmg;
      f.sq.hit(0.3);
      break;
    }
    case 'block': Kit.sound.play('block', at); KB.vfx.ring(ev.x, ev.y - 9, '#ffffff', 12, 10, 1); fx.burst(ev.x, ev.y - 9, Kit.playerColor(ev.index + 1), 4, 50); break;
    case 'shieldbreak': Kit.sound.play('shieldbreak', at); fx.shake(3); KB.vfx.ring(ev.x, ev.y - 9, '#ffffff', 22, 22, 1); fx.burst(ev.x, ev.y - 9, Kit.playerColor(ev.index + 1), 20, 90); break;
    case 'ko': {
      Kit.sound.play('ko', at);
      KB.vfx.ko(Math.max(6, Math.min(Kit.WIDTH - 6, ev.edgeX)), Math.max(6, Math.min(Kit.HEIGHT - 6, ev.edgeY)), color);
      fx.burst(ev.edgeX, ev.edgeY, color, 24, 150);
      fx.shake(4);
      fx.flash('#ffffff', 0.12);
      fx.pop('KO!', Math.max(20, Math.min(Kit.WIDTH - 20, ev.edgeX)), Math.max(14, Math.min(Kit.HEIGHT - 30, ev.edgeY)), '#ffcf3f', { scale: 2 });
      if (ev.by >= 0 && ev.by !== ev.index) stats.kos[ev.by] += 1;
      break;
    }
    case 'respawn': Kit.sound.play('respawn', at); f.lastX = f.x; f.lastY = f.y; KB.vfx.ring(ev.x, ev.y, color, 18, 26); KB.vfx.puff(ev.x, ev.y, 0, 6, color); break;
    case 'ledge': Kit.sound.play('ledge', at); f.lastX = f.x; f.lastY = f.y; break;
    case 'wavedash': Kit.sound.play('roll', { ...at, pitch: 5 }); KB.vfx.puff(ev.x - ev.dir * 3, ev.y, -ev.dir, 2 + Math.round(ev.speed * 2)); KB.vfx.ring(ev.x, ev.y - 1, '#ffffff', 10, 10, 0.25); f.sq.hit(0.2); break;
    case 'roll': Kit.sound.play('roll', at); KB.vfx.puff(ev.x, ev.y, -f.face, 3); break;
    case 'fastfall': KB.vfx.streak(ev.x, ev.y); break;
    case 'tech': Kit.sound.play('ledge', at); break;
    case 'bounce': Kit.sound.play('land', at); KB.vfx.puff(ev.x, ev.y, -1, 3); KB.vfx.puff(ev.x, ev.y, 1, 3); break;
    case 'boom': Kit.sound.play('boom', at); fx.shake(3); KB.vfx.ring(ev.x, ev.y - 4, '#ffcf7a', 26, 16, 1); fx.burst(ev.x, ev.y, '#ffcf7a', 12, 100); break;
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
    if (world.freeze > 0) return;
    if (f.state === 'hitstun' && Math.hypot(f.vx, f.vy) > 1.5 && f.t % 2 === 0) KB.vfx.dot(f.x, f.y - 9, '#ffffff', 3);
    if (f.state === 'wavedash' && f.t % 2 === 0 && Math.abs(f.vx) > 0.3) KB.vfx.puff(f.x - Math.sign(f.vx) * 4, f.y, -Math.sign(f.vx), 2);
    const dashing = f.state === 'attack' && f.moveName === 'dash';
    if (f.grounded && ((f.state === 'idle' && Math.abs(f.vx) > 1 && f.t % 5 === 0) || (dashing && f.mt % 3 === 0))) KB.vfx.puff(f.x - Math.sign(f.vx) * 4, f.y, -Math.sign(f.vx), 1);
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
  if (world && mode !== 'title' && mode !== 'select') {
    KB.render.update(world);
    updateCamera();
  }
  KB.vfx.step();
}

/** Ease the pan of the world toward the middle of the fighters, a little, so that the view follows the fight. */
function updateCamera() {
  const live = world.fighters.filter((f) => f.state !== 'dead');
  const clamp = (v, lim) => Math.max(-lim, Math.min(lim, v));
  const mx = live.length ? live.reduce((sum, f) => sum + f.x, 0) / live.length : Kit.WIDTH / 2;
  const my = live.length ? live.reduce((sum, f) => sum + f.y - 9, 0) / live.length : Kit.HEIGHT / 2;
  cam.px = cam.x;
  cam.py = cam.y;
  cam.x += (clamp((Kit.WIDTH / 2 - mx) * 0.22, 14) - cam.x) * 0.07;
  cam.y += (clamp((Kit.HEIGHT / 2 - my) * 0.18, 9) - cam.y) * 0.07;
}

function drawFight(alpha) {
  const offset = fx.offset();
  const camX = Kit.feel.lerp(cam.px, cam.x, alpha);
  const camY = Kit.feel.lerp(cam.py, cam.y, alpha);
  KB.render.background(ctx, time, camX, camY);
  ctx.save();
  ctx.translate(KB.vfx.snap(camX + offset[0]), KB.vfx.snap(camY + offset[1]));
  KB.render.stage(ctx, world.stage, world, time);
  world.projectiles.forEach((p) => KB.render.projectile(ctx, p, world, alpha));
  world.fighters.forEach((f) => KB.render.fighter(ctx, f, alpha, time, world));
  KB.vfx.draw(ctx, world.freeze > 0 ? 0 : alpha);
  fx.draw(ctx);
  ctx.restore();
  KB.render.offscreen(ctx, world, camX, camY);
  KB.render.hud(ctx, world);
}

function draw(alpha) {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.globalAlpha = 1;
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
