// Star Catcher: each player drives a catcher bot and catches what falls from
// the night sky for one minute. A star is 1 point and a comet is 3. A rock
// costs 2 points and stops the bot for a moment. One or two players; with
// two, the higher score wins. As a demo, two bots play each other.

const ROUND_SECONDS = 60;
const DEMO_ROUND_SECONDS = 30;
const LAST_SECONDS = 10;            // The clock is red and ticks in this part.
const OVER_LOCK_SECONDS = 1.5;      // Buttons do nothing this long after the end.
const OVER_IDLE_SECONDS = 30;       // The end screen goes to the ready screen after this.
const DEMO_OVER_SECONDS = 3;
const GROUND_Y = 164;
const SPRITE_SCALE = 2;            // Sprites are drawn at twice their size.
const BOT_WIDTH = 16 * SPRITE_SCALE;
const BOT_HEIGHT = 9 * SPRITE_SCALE;
const BOT_Y = GROUND_Y - BOT_HEIGHT;
const BOT_SPEED = 170;              // Game pixels per second.
const STUN_SECONDS = 0.8;
const ROCK_COST = 2;
const SPAWN_SECONDS = [0.8, 0.34];  // Time between items: at the start, at the end.
const FALL_SPEED = [48, 105];       // Fall speed: at the start, at the end.
const COMET_SPEED_FACTOR = 1.5;
const ROCK_CHANCE = [0.18, 0.34];
const COMET_CHANCE = 0.09;
const ITEM_HALF = 7;                // From the left edge of an item to its center.
const AI_THINK_SECONDS = 0.2;
const AI_ROCK_MARGIN = 26;          // A demo bot keeps this far from a rock above it.
const PLAYER_COLORS = [Kit.playerColor(1), Kit.playerColor(2)];
const BOWL_COLORS = ['#c4e2ff', '#fff1bf'];
const SKY_BANDS = ['#0b0b2a', '#141040', '#23155a', '#3a1c6e', '#5a2479', '#7e2f7c'];

const STAR = ['...y...', '..yyy..', 'yywyyyy', '.yyyyy.', '.yyyyy.', 'yyy.yyy', 'yy...yy'];
const ROCK = ['..gggg..', '.gghggg.', 'gghggggg', 'gggggdgg', 'ggdggggg', '.gggggd.', '..gddd..'];
const BOT = [
  'c..............c',
  'cc............cc',
  'cccccccccccccccc',
  '.cccccccccccccc.',
  '..bbbbbbbbbbbb..',
  '..bwkbbbbbbwkb..',
  '..bbbbbbbbbbbb..',
  '..dd.dd..dd.dd..',
  '...dd......dd...',
];
const KINDS = {
  // Orange, so that a star is not the yellow of Player 2.
  star: { rows: STAR, palette: { y: '#ff9a2e', w: '#ffe2b0' }, points: 1, color: '#ff9a2e' },
  comet: { rows: STAR, palette: { y: '#58f0e6', w: '#ffffff' }, points: 3, color: '#58f0e6' },
  rock: { rows: ROCK, palette: { g: '#8a8fa8', h: '#c4c8dc', d: '#565a72' }, points: -ROCK_COST, color: '#8a8fa8' },
};

const ctx = Kit.screen();
const fx = Kit.effects();
const lobby = Kit.lobby(2);
const backdropStars = Array.from({ length: 46 }, () => (
  { x: Math.floor(Kit.random(0, Kit.WIDTH)), y: Math.floor(Kit.random(0, 120)), phase: Kit.random(0, 6) }));

let mode = 'ready';     // ready | play | over
let bots = [];
let items = [];
let timeLeft = 0;
let roundSeconds = ROUND_SECONDS;
let spawnIn = 0;
let overFor = 0;
let clock = 0;          // Seconds since the page opened, for small animations.

/** Start a round with one bot for each `true` in `playing`. */
function startRound(playing) {
  const count = playing.filter(Boolean).length;
  let slot = 0;
  bots = [];
  playing.forEach((isIn, index) => {
    if (!isIn) return;
    slot += 1;
    bots.push({ index, x: (Kit.WIDTH * slot) / (count + 1) - BOT_WIDTH / 2, score: 0, stun: 0, think: 0, aim: 0 });
  });
  items = [];
  fx.clear();
  roundSeconds = Kit.attract ? DEMO_ROUND_SECONDS : ROUND_SECONDS;
  timeLeft = roundSeconds;
  spawnIn = 0.5;
  mode = 'play';
  Kit.tune([392, 523, 659, 784]);
}

/** Return the value between the two numbers of `range` for this moment of the round. */
function ramp(range) {
  return range[0] + (range[1] - range[0]) * (1 - timeLeft / roundSeconds);
}

/** Put one new item at the top of the sky. */
function spawnItem() {
  const roll = Math.random();
  const kind = roll < COMET_CHANCE ? 'comet' : roll < COMET_CHANCE + ramp(ROCK_CHANCE) ? 'rock' : 'star';
  const speed = ramp(FALL_SPEED) * (kind === 'comet' ? COMET_SPEED_FACTOR : 1) * Kit.random(0.85, 1.15);
  items.push({ kind, x: Kit.random(8, Kit.WIDTH - 24), y: -16, speed });
}

/** Return the direction (-1, 0, 1) a demo bot moves in this step. */
function demoMove(bot, dt) {
  bot.think -= dt;
  if (bot.think <= 0) {
    bot.think = AI_THINK_SECONDS;
    const other = bots.find((b) => b !== bot);
    const center = bot.x + BOT_WIDTH / 2;
    let best = null;
    for (const item of items) {
      if (item.kind === 'rock') continue;
      const reach = BOT_SPEED * ((BOT_Y - item.y) / item.speed);
      const distance = Math.abs(item.x + ITEM_HALF - center);
      const otherIsNearer = other && Math.abs(item.x + ITEM_HALF - (other.x + BOT_WIDTH / 2)) < distance;
      if (distance > reach || otherIsNearer) continue;
      if (!best || item.y > best.y) best = item;
    }
    bot.aim = best ? best.x + ITEM_HALF : center;
    const rock = items.find((item) => item.kind === 'rock' && item.y > BOT_Y - 60
      && Math.abs(item.x + ITEM_HALF - bot.aim) < AI_ROCK_MARGIN);
    if (rock) bot.aim = rock.x + ITEM_HALF + (center < rock.x + ITEM_HALF ? -1 : 1) * (AI_ROCK_MARGIN + 4);
  }
  const delta = bot.aim - (bot.x + BOT_WIDTH / 2);
  return Math.abs(delta) < 2 ? 0 : Math.sign(delta);
}

/** A bot caught an item: change the score and show it. */
function caught(bot, item) {
  const kind = KINDS[item.kind];
  const x = bot.x + BOT_WIDTH / 2;
  if (item.kind === 'rock') {
    bot.score = Math.max(0, bot.score - ROCK_COST);
    bot.stun = STUN_SECONDS;
    fx.shake(3);
    fx.burst(x, BOT_Y, kind.color, 14, 90);
    fx.pop(`-${ROCK_COST}`, x, BOT_Y - 10, '#ff5a5a');
    Kit.noise(0.25);
    Kit.tone(160, 0.25, { to: 60, type: 'sawtooth' });
  } else {
    bot.score += kind.points;
    fx.burst(x, BOT_Y, kind.color, item.kind === 'comet' ? 18 : 8);
    fx.pop(`+${kind.points}`, x, BOT_Y - 10, kind.color);
    if (item.kind === 'comet') Kit.tune([784, 988, 1319], 0.05);
    else Kit.tone(660 + bot.index * 120, 0.08, { to: 990 + bot.index * 120 });
  }
}

/** Do one step of a round. */
function updatePlay(dt) {
  const before = Math.ceil(timeLeft);
  timeLeft -= dt;
  if (!Kit.attract && timeLeft <= LAST_SECONDS && Math.ceil(timeLeft) !== before && timeLeft > 0) Kit.tone(880, 0.05);
  spawnIn -= dt;
  if (spawnIn <= 0 && timeLeft > 1) {
    spawnItem();
    spawnIn = ramp(SPAWN_SECONDS);
  }
  for (const bot of bots) {
    bot.stun = Math.max(0, bot.stun - dt);
    const move = Kit.attract ? demoMove(bot, dt) : Kit.inputs[bot.index].x;
    if (bot.stun === 0) bot.x = Math.max(0, Math.min(Kit.WIDTH - BOT_WIDTH, bot.x + move * BOT_SPEED * dt));
  }
  for (const item of items) {
    item.y += item.speed * dt;
    if (item.kind === 'comet' && Math.random() < 0.5) fx.burst(item.x + ITEM_HALF, item.y, '#2aa6c9', 1, 12);
    const height = KINDS[item.kind].rows.length * SPRITE_SCALE;
    const center = item.x + ITEM_HALF;
    const catcher = item.y + height >= BOT_Y && item.y + height <= BOT_Y + 8
      && bots.find((bot) => center >= bot.x - 1 && center <= bot.x + BOT_WIDTH + 1);
    if (catcher) {
      caught(catcher, item);
      item.gone = true;
    } else if (item.y + height >= GROUND_Y) {
      fx.burst(center, GROUND_Y - 1, KINDS[item.kind].color, 4, 30);
      item.gone = true;
    }
  }
  items = items.filter((item) => !item.gone);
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
    if (Kit.attract) startRound([true, true]);
    else if (lobby.update(dt)) startRound(lobby.joined);
  } else if (mode === 'play') {
    updatePlay(dt);
  } else {
    overFor += dt;
    const pressed = Kit.inputs.some((input) => input.mainPressed);
    if (Kit.attract) {
      if (overFor > DEMO_OVER_SECONDS) startRound([true, true]);
    } else if ((pressed && overFor > OVER_LOCK_SECONDS) || overFor > OVER_IDLE_SECONDS) {
      lobby.reset();
      mode = 'ready';
    }
  }
}

/** Draw the night sky, the moon, the hills and the ground. */
function drawBackdrop() {
  SKY_BANDS.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, index * 28, Kit.WIDTH, 28);
  });
  backdropStars.forEach((star) => {
    ctx.fillStyle = Math.sin(clock * 2 + star.phase) > 0.2 ? '#ffffff' : '#8f86c9';
    ctx.fillRect(star.x, star.y, 1, 1);
  });
  Kit.disc(ctx, 292, 42, 11, '#ffe9b0');
  ctx.fillStyle = '#e8c98a';
  ctx.fillRect(286, 37, 4, 3);
  ctx.fillRect(294, 45, 5, 3);
  ctx.fillRect(295, 35, 2, 2);
  ctx.fillStyle = '#2b1452';
  for (let x = 0; x < Kit.WIDTH; x += 2) {
    const height = 18 + Math.round(10 * Math.sin(x / 34) + 6 * Math.sin(x / 13 + 2));
    ctx.fillRect(x, GROUND_Y - height, 2, height);
  }
  ctx.fillStyle = '#1a0d38';
  ctx.fillRect(0, GROUND_Y, Kit.WIDTH, Kit.HEIGHT - GROUND_Y);
  ctx.fillStyle = '#4d2a8c';
  ctx.fillRect(0, GROUND_Y, Kit.WIDTH, 1);
}

/** Draw the catcher bots and the falling items. */
function drawWorld() {
  for (const item of items) Kit.sprite(ctx, KINDS[item.kind].rows, KINDS[item.kind].palette, item.x, item.y, SPRITE_SCALE);
  for (const bot of bots) {
    if (bot.stun > 0 && Math.floor(clock * 20) % 2 === 0) continue;   // A stopped bot blinks.
    const palette = { b: PLAYER_COLORS[bot.index], c: BOWL_COLORS[bot.index], w: '#fff', k: '#10102a', d: '#2b2b4a' };
    Kit.sprite(ctx, BOT, palette, bot.x, BOT_Y, SPRITE_SCALE);
  }
}

/** Draw the scores and the clock. */
function drawHud() {
  bots.forEach((bot) => {
    const right = bot.index === 1;
    Kit.text(ctx, `P${bot.index + 1} ${bot.score}`, right ? Kit.WIDTH - 8 : 8, 6,
      { color: PLAYER_COLORS[bot.index], scale: 2, align: right ? 'right' : 'left', shadow: '#000' });
  });
  const seconds = Math.max(0, Math.ceil(timeLeft));
  Kit.text(ctx, seconds, Kit.WIDTH / 2, 6,
    { color: seconds <= LAST_SECONDS ? '#ff5a5a' : '#fff', scale: 2, align: 'center', shadow: '#000' });
}

/** Draw the ready screen: the name, how to play, and the lobby. */
function drawReady() {
  const bob = Math.round(Math.sin(clock * 2.5) * 2);
  Kit.text(ctx, 'STAR CATCHER', Kit.WIDTH / 2, 15 + bob, { color: '#ffcf3f', scale: 3, align: 'center', shadow: '#7a2f7c' });
  const rows = [['star', '+1'], ['comet', '+3'], ['rock', `-${ROCK_COST}`]];
  rows.forEach(([kind, label], index) => {
    const x = 70 + index * 66;
    Kit.sprite(ctx, KINDS[kind].rows, KINDS[kind].palette, x, 48, SPRITE_SCALE);
    Kit.text(ctx, label, x + 20, 48, { color: KINDS[kind].color, scale: 2, shadow: '#000' });
  });
  Kit.controlRow(ctx, 69, [{ stick: 'lr', text: 'MOVE', color: '#d9d4ff' }]);
  Kit.text(ctx, `MOST POINTS IN ${ROUND_SECONDS} SECONDS WINS`, Kit.WIDTH / 2, 102, { color: '#d9d4ff', align: 'center', shadow: '#000' });
  Kit.drawLobby(ctx, lobby, 114);
}

/** Draw the end of a round: the winner, or the score of one player. */
function drawOver() {
  const best = Math.max(...bots.map((bot) => bot.score));
  const winners = bots.filter((bot) => bot.score === best);
  let line = `SCORE ${best}`;
  let color = '#ffcf3f';
  if (bots.length > 1 && winners.length > 1) line = 'DRAW!';
  else if (bots.length > 1) { line = `P${winners[0].index + 1} WINS!`; color = PLAYER_COLORS[winners[0].index]; }
  Kit.text(ctx, 'TIME!', Kit.WIDTH / 2, 44, { color: '#fff', scale: 2, align: 'center', shadow: '#000' });
  Kit.text(ctx, line, Kit.WIDTH / 2, 68, { color, scale: 4, align: 'center', shadow: '#000' });
  if (!Kit.attract && overFor > OVER_LOCK_SECONDS && Math.floor(clock * 2.5) % 2 === 0) {
    Kit.control(ctx, Kit.WIDTH / 2, 104, { buttons: [Kit.BUTTON.main], text: 'PLAY AGAIN', align: 'center' });
  }
}

/** Draw one frame. */
function draw() {
  ctx.save();
  ctx.translate(...fx.offset());
  drawBackdrop();
  if (mode !== 'ready') drawWorld();
  fx.draw(ctx);
  ctx.restore();
  if (mode === 'ready') drawReady();
  else drawHud();
  if (mode === 'over') drawOver();
}

Kit.run(update, draw);
