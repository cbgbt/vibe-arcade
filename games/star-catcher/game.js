// Star Catcher: each player drives a catcher bot and catches what falls from
// the night sky for one minute. A star is 1 point and a comet is 3. A rock
// costs 2 points and stops the bot for a moment. One or two players; with
// two, the higher score wins. As a demo, two bots play each other.
//
// The music follows the game: the lobby song on the ready screen, a
// countdown song under "3 2 1", the main song for the round (its climax
// comes in the last 10 seconds), and a jingle for the result. The main song
// is at 120 beats a minute, so each second of the round clock is two beats.
// The round clock is the song clock (Kit.music.beat): the count, the ticks of
// the last seconds and the chime at 0 are put on the clock on their beats.

const ROUND_SECONDS = 60;
const DEMO_ROUND_SECONDS = 30;
const LAST_SECONDS = 10;            // The clock is red and ticks in this part, and the music goes up.
const LAST_TICK_PITCH = 7;          // Semitones up of the tick in the last 3 seconds.
const LAST_TICK_FROM = 3;
const COUNT_SECONDS = 3;            // The countdown before a round: one number each second.
const BEATS_PER_SECOND = 2;         // The songs are at 120 beats a minute.
const GO_SECONDS = 0.6;             // "GO!" shows this long at the start of a round.
const RESULT_DELAY = 0.6;           // s from "TIME!" to the result and its jingle.
const LOBBY_SONG_DELAY = 4;         // s from "TIME!" to the lobby song on the end screen, after the jingle.
const OVER_LOCK_SECONDS = 1.5;      // Buttons do nothing this long after the end.
const OVER_IDLE_SECONDS = 30;       // The end screen goes to the ready screen after this.
const DEMO_OVER_SECONDS = 3;
const GROUND_Y = 164;
const SPRITE_SCALE = 2;             // Sprites are drawn at twice their size.
const BOT_COLUMNS = 16;
const BOT_WIDTH = BOT_COLUMNS * SPRITE_SCALE;
const BOT_HEIGHT = 9 * SPRITE_SCALE;
const BOT_Y = GROUND_Y - BOT_HEIGHT;
const BOT_SPEED = 170;              // Game pixels per second at full speed.
const BOT_ACCEL = 1500;             // px/s^2: full speed in 0.11 s.
const BOT_BRAKE = 2400;             // px/s^2: a stop from full speed in 0.07 s; a turn adds it to BOT_ACCEL.
const STUN_SECONDS = 0.8;
const HURT_FLASH_SECONDS = 0.1;     // A bot that a rock hits is white this long.
const ROCK_COST = 2;
const SPAWN_SECONDS = [0.8, 0.34];  // Time between items: at the start, at the end.
const FALL_SPEED = [48, 105];       // Fall speed in px/s: at the start, at the end.
const FALL_SPREAD = [0.85, 1.15];   // Each item's speed is the ramp times a factor in this range.
const COMET_SPEED_FACTOR = 1.5;
const ROCK_CHANCE = [0.18, 0.34];
const COMET_CHANCE = 0.09;
const ITEM_HALF = 7;                // From the left edge of an item to its center.
// Near misses go the player's way: the catch box is wider than the bot and a
// rock must hit well inside the bot.
const CATCH_MARGIN = 4;             // px: a catch counts this far past each side of the bot.
const CATCH_ABOVE = 3;              // px: a catch counts this far above the bowl's rim...
const CATCH_BELOW = 9;              // ...and down to this far below it.
const ROCK_INSET = 6;               // px: a rock's center must be this far inside each side of the bot.
const ROCK_BELOW = 3;               // px: a rock must come this far below the rim to hit...
const ROCK_DEPTH = 12;              // ...and hits until this far below it.
const ROCK_SHAKE = [2, 3.5];        // px of shake for the slowest and the fastest rock.
const STREAK_SECONDS = 1.6;         // A catch within this time of the last one makes the streak longer.
const STREAK_STEPS = [0, 2, 4, 7, 9, 12];  // Semitones of the catch sound along a streak: the major pentatonic.
const PLAYER_PITCH = [0, -5];       // Semitones of each player's catch sounds: Player 2 a fourth lower.
const SQUASH = { star: 0.22, comet: 0.4, rock: 0.5, recover: -0.3 };
const BUMP_SECONDS = 0.25;          // A score or the clock jumps up this long when it changes.
const BUMP_PIXELS = 3;
const AI_THINK_SECONDS = 0.2;
const AI_ROCK_MARGIN = 26;          // A demo bot keeps this far from a rock above it.
const DIZZY_STARS = 3;              // Small stars that turn above a stopped bot.
const DIZZY_RADIUS = 9;
const DIZZY_TURNS = 1.6;            // Turns in one second.
const DIZZY_LIFT = 6;               // px above the bot's rim of the middle of the turning stars.
const PLAYER_COLORS = [Kit.playerColor(1), Kit.playerColor(2)];
const BOWL_COLORS = ['#c4e2ff', '#fff1bf'];
const STUN_COLORS = ['#3d5a7a', '#7a6a3a'];   // Each player's color, dark, while the bot is stopped.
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
  // Orange, so that a star is not the yellow of Player 2. sound: the effect of a catch.
  star: { rows: STAR, palette: { y: '#ff9a2e', w: '#ffe2b0' }, points: 1, color: '#ff9a2e', sound: 'catch' },
  comet: { rows: STAR, palette: { y: '#58f0e6', w: '#ffffff' }, points: 3, color: '#58f0e6', sound: 'comet' },
  rock: { rows: ROCK, palette: { g: '#8a8fa8', h: '#c4c8dc', d: '#565a72' }, points: -ROCK_COST, color: '#8a8fa8' },
};
const WHITE_BOT = { b: '#fff', c: '#fff', w: '#fff', k: '#fff', d: '#fff' };

const ctx = Kit.screen();
const fx = Kit.effects();
const stop = Kit.feel.hitstop();
const lobby = Kit.lobby(2);
const backdropStars = Array.from({ length: 46 }, () => (
  { x: Math.floor(Kit.random(0, Kit.WIDTH)), y: Math.floor(Kit.random(0, 120)), phase: Kit.random(0, 6) }));

let mode = 'ready';     // ready | count | play | over
let bots = [];
let items = [];
let elapsed = 0;        // Seconds of the round, from the beat of the main song.
let countCue = 0;       // The next beat of the countdown song that gets a count sound.
let mainQueued = false; // The main song is on the clock for the end of the countdown.
let warnCue = 0;        // The next beat of the main song that gets a tick of the last seconds.
let lastSecond = 0;     // The whole second of the clock that was shown last.
let timeupQueued = false;
let roundSeconds = ROUND_SECONDS;
let spawnIn = 0;
let ending = false;     // The time is over; the round ends when the hitstop is done.
let overFor = 0;
let clockBump = 0;      // Seconds left of the clock's jump.
let clock = 0;          // Seconds since the page opened, for small animations.

/** Return the seconds left in the round. */
function timeLeft() {
  return roundSeconds - elapsed;
}

/** Go to the ready screen and its song. */
function enterReady() {
  mode = 'ready';
  lobby.reset();
  Kit.music.intensity(0);
  Kit.music.play('lobby');
}

/** Put one bot on the ground for each `true` in `playing`, and empty the sky. */
function placeBots(playing) {
  const count = playing.filter(Boolean).length;
  let slot = 0;
  bots = [];
  playing.forEach((isIn, index) => {
    if (!isIn) return;
    slot += 1;
    bots.push({
      index, x: (Kit.WIDTH * slot) / (count + 1) - BOT_WIDTH / 2, y: BOT_Y, vx: 0,
      score: 0, stun: 0, hurt: 0, bump: 0, streak: 0, streakFor: 0, think: 0, aim: 0,
      squash: Kit.feel.squash(),
    });
  });
  bots.forEach(Kit.feel.mark);
  items = [];
  fx.clear();
  roundSeconds = Kit.attract ? DEMO_ROUND_SECONDS : ROUND_SECONDS;
  elapsed = 0;
  warnCue = (roundSeconds - LAST_SECONDS) * BEATS_PER_SECOND;
  lastSecond = roundSeconds;
  timeupQueued = false;
  mainQueued = false;
  clockBump = 0;
  ending = false;
}

/** Start the countdown before a round, with its song. */
function enterCount(playing) {
  placeBots(playing);
  mode = 'count';
  Kit.music.play('countdown', { fade: 0.1 });
  Kit.sound.play('count', { quantize: BEATS_PER_SECOND });   // On the first beat of the countdown song.
  countCue = BEATS_PER_SECOND;
}

/** Start the round: the clock runs and items fall. */
function startPlay() {
  mode = 'play';
  elapsed = 0;
  spawnIn = 0.5;
}

/**
 * Do one step of the countdown. One beat before each second of the
 * countdown song, the count sound goes on the clock for that second; one
 * beat before its end, the main song and the "go" sound go on the clock for
 * the end. The round starts when the main song does.
 */
function updateCount(dt) {
  updateBots(dt);
  const beat = Kit.music.beat;
  if (beat === null) return;
  if (Kit.music.playing === 'main') {
    if (beat >= 0) startPlay();
    return;
  }
  const end = COUNT_SECONDS * BEATS_PER_SECOND;
  if (countCue < end && beat >= countCue - 1) {
    Kit.sound.play('count', { quantize: BEATS_PER_SECOND });
    countCue += BEATS_PER_SECOND;
  }
  if (!mainQueued && beat >= end - 1) {
    mainQueued = true;
    Kit.music.intensity(0);
    Kit.music.play('main', { quantize: BEATS_PER_SECOND, fade: 0.05 });
    Kit.sound.play('go', { quantize: BEATS_PER_SECOND });
  }
}

/** Return the value between the two numbers of `range` for this moment of the round. */
function ramp(range) {
  return range[0] + (range[1] - range[0]) * Kit.feel.clamp(elapsed / roundSeconds, 0, 1);
}

/** Put one new item at the top of the sky. */
function spawnItem() {
  const roll = Math.random();
  const kind = roll < COMET_CHANCE ? 'comet' : roll < COMET_CHANCE + ramp(ROCK_CHANCE) ? 'rock' : 'star';
  const speed = ramp(FALL_SPEED) * (kind === 'comet' ? COMET_SPEED_FACTOR : 1) * Kit.random(...FALL_SPREAD);
  const item = { kind, x: Kit.random(8, Kit.WIDTH - 24), y: -16, speed };
  Kit.feel.mark(item);
  items.push(item);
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
  // Let go of the stick in time to stop at the aim, as a player does.
  const delta = bot.aim - (bot.x + BOT_WIDTH / 2);
  const stopping = (bot.vx * bot.vx) / (2 * BOT_BRAKE);
  return Math.abs(delta) <= Math.max(2, stopping) ? 0 : Math.sign(delta);
}

/** Move `bot` one step toward the direction `move` (-1, 0, 1) with acceleration and braking. */
function moveBot(bot, move, dt) {
  const target = bot.stun > 0 ? 0 : move * BOT_SPEED;
  const turning = target !== 0 && Math.sign(bot.vx) === -Math.sign(target);
  const rate = target === 0 ? BOT_BRAKE : BOT_ACCEL + (turning ? BOT_BRAKE : 0);
  bot.vx = Kit.feel.approach(bot.vx, target, rate * dt);
  const x = bot.x + bot.vx * dt;
  bot.x = Kit.feel.clamp(x, 0, Kit.WIDTH - BOT_WIDTH);
  if (bot.x !== x) bot.vx = 0;
}

/** Do one step of each bot: the stun, the streak, the move. */
function updateBots(dt) {
  for (const bot of bots) {
    Kit.feel.mark(bot);
    bot.squash.update(dt);
    bot.hurt = Math.max(0, bot.hurt - dt);
    bot.streakFor = Math.max(0, bot.streakFor - dt);
    if (bot.stun > 0) {
      bot.stun = Math.max(0, bot.stun - dt);
      if (bot.stun === 0) recover(bot);
    }
    moveBot(bot, Kit.attract ? demoMove(bot, dt) : Kit.inputs[bot.index].x, dt);
  }
  separateBots();
}

/**
 * Keep two bots from going through each other: push them apart by half the
 * overlap each (all of it on the free one at a wall) and stop the parts of
 * their speeds that go toward each other. So the two bowls never cover one
 * another and no catch is unclear.
 */
function separateBots() {
  if (bots.length < 2) return;
  const [left, right] = bots[0].x <= bots[1].x ? bots : [bots[1], bots[0]];
  const overlap = left.x + BOT_WIDTH - right.x;
  if (overlap <= 0) return;
  const maxX = Kit.WIDTH - BOT_WIDTH;
  let leftShift = Math.min(overlap / 2, left.x);
  const rightShift = Math.min(overlap - leftShift, maxX - right.x);
  leftShift = overlap - rightShift;
  left.x -= leftShift;
  right.x += rightShift;
  left.vx = Math.min(left.vx, 0);
  right.vx = Math.max(right.vx, 0);
}

/** A bot can move again after a rock: say so with a sound, a hop and sparks. */
function recover(bot) {
  bot.squash.hit(SQUASH.recover);
  fx.burst(bot.x + BOT_WIDTH / 2, BOT_Y + 4, PLAYER_COLORS[bot.index], 6, 40);
  Kit.sound.play('recover', { pitch: PLAYER_PITCH[bot.index] });
}

/** Return the pitch in semitones of a catch sound of `bot`, by its player and its streak. */
function catchPitch(bot) {
  return PLAYER_PITCH[bot.index] + STREAK_STEPS[Math.min(bot.streak, STREAK_STEPS.length - 1)];
}

/** A bot caught a star or a comet: add the points and show and play it. */
function caught(bot, item) {
  const kind = KINDS[item.kind];
  const x = bot.x + BOT_WIDTH / 2;
  bot.streak = bot.streakFor > 0 ? bot.streak + 1 : 0;
  bot.streakFor = STREAK_SECONDS;
  bot.score += kind.points;
  bot.bump = BUMP_SECONDS;
  bot.squash.hit(SQUASH[item.kind]);
  fx.burst(x, BOT_Y, kind.color, item.kind === 'comet' ? 18 : 8);
  fx.pop(`+${kind.points}`, x, BOT_Y - 10, kind.color);
  Kit.sound.play(kind.sound, { pitch: catchPitch(bot) });
  if (item.kind === 'comet') stop.start(Kit.feel.FEEL.hitstop.light);
}

/** A rock hit a bot: take the points, stop the bot, and make the hit felt by its speed. */
function hitByRock(bot, item) {
  const x = bot.x + BOT_WIDTH / 2;
  const fastest = FALL_SPEED[1] * FALL_SPREAD[1];
  const slowest = FALL_SPEED[0] * FALL_SPREAD[0];
  const force = Kit.feel.clamp((item.speed - slowest) / (fastest - slowest), 0, 1);
  bot.score = Math.max(0, bot.score - ROCK_COST);
  bot.bump = BUMP_SECONDS;
  bot.stun = STUN_SECONDS;
  bot.hurt = HURT_FLASH_SECONDS;
  bot.vx = 0;
  bot.streak = 0;
  bot.streakFor = 0;
  bot.squash.hit(SQUASH.rock);
  stop.start(Kit.feel.FEEL.hitstop.medium);   // A hit that hurts: the medium tier, as each impact on the cabinet.
  fx.shake(Kit.feel.lerp(ROCK_SHAKE[0], ROCK_SHAKE[1], force));
  fx.burst(x, BOT_Y, KINDS.rock.color, 14, 90);
  fx.pop(`-${ROCK_COST}`, x, BOT_Y - DIZZY_LIFT - 14, '#ff5a5a');   // Above the turning stars.
  Kit.sound.play('crash');
}

/** Return the bot that `item` lands in now, or null. Stars and comets get a wide box, rocks a narrow one. */
function botUnder(item) {
  const bottom = item.y + KINDS[item.kind].rows.length * SPRITE_SCALE;
  const center = item.x + ITEM_HALF;
  if (item.kind === 'rock') {
    if (bottom < BOT_Y + ROCK_BELOW || bottom > BOT_Y + ROCK_DEPTH) return null;
    return nearest(center, bots.filter((bot) => center >= bot.x + ROCK_INSET && center <= bot.x + BOT_WIDTH - ROCK_INSET));
  }
  if (bottom < BOT_Y - CATCH_ABOVE || bottom > BOT_Y + CATCH_BELOW) return null;
  return nearest(center, bots.filter((bot) => center >= bot.x - CATCH_MARGIN && center <= bot.x + BOT_WIDTH + CATCH_MARGIN));
}

/** Return the bot of `list` whose middle is nearest to `x`, or null for an empty list. */
function nearest(x, list) {
  const distance = (bot) => Math.abs(bot.x + BOT_WIDTH / 2 - x);
  return list.reduce((best, bot) => (!best || distance(bot) < distance(best) ? bot : best), null);
}

/** Do one step of the falling items. */
function updateItems(dt) {
  for (const item of items) {
    Kit.feel.mark(item);
    item.y += item.speed * dt;
    if (item.kind === 'comet' && Math.random() < 0.5) fx.burst(item.x + ITEM_HALF, item.y, '#2aa6c9', 1, 12);
    const bot = botUnder(item);
    if (bot) {
      if (item.kind === 'rock') hitByRock(bot, item);
      else caught(bot, item);
      item.gone = true;
    } else if (item.y + KINDS[item.kind].rows.length * SPRITE_SCALE >= GROUND_Y) {
      fx.burst(item.x + ITEM_HALF, GROUND_Y - 1, KINDS[item.kind].color, 4, 30);
      item.gone = true;
    }
  }
  items = items.filter((item) => !item.gone);
}

/**
 * Do one step of the round clock. The clock is the beat of the main song, so
 * it runs on in a hitstop, as the music does. Each tick of the last seconds,
 * and the chime at 0, go on the clock one beat before their second, so that
 * they sound on its beat.
 */
function updateClock() {
  const beat = Kit.music.playing === 'main' ? Kit.music.beat : null;
  if (beat === null) return;
  elapsed = Math.max(0, beat / BEATS_PER_SECOND);
  const roundBeats = roundSeconds * BEATS_PER_SECOND;
  if (!Kit.attract) {
    if (warnCue < roundBeats && beat >= warnCue - 1) {
      const secondsLeft = (roundBeats - warnCue) / BEATS_PER_SECOND;
      Kit.sound.play('warn', { quantize: BEATS_PER_SECOND, pitch: secondsLeft <= LAST_TICK_FROM ? LAST_TICK_PITCH : 0 });
      warnCue += BEATS_PER_SECOND;
    }
    if (!timeupQueued && beat >= roundBeats - 1) {
      timeupQueued = true;
      Kit.sound.play('timeup', { quantize: BEATS_PER_SECOND });
    }
  }
  const second = Math.ceil(timeLeft());
  if (second !== lastSecond) {
    lastSecond = second;
    if (second <= LAST_SECONDS && second >= 1 && !Kit.attract) {
      if (second === LAST_SECONDS) Kit.music.intensity(1);
      clockBump = BUMP_SECONDS;
    }
  }
  if (beat >= roundBeats) timeUp();
}

/** Do one step of the world of a round: new items, the bots, the items. */
function updatePlay(dt) {
  spawnIn -= dt;
  if (spawnIn <= 0 && timeLeft() > 1) {
    spawnItem();
    spawnIn = ramp(SPAWN_SECONDS);
  }
  updateBots(dt);
  updateItems(dt);
}

/** The time is over: stop the world on a chime and a flash; finishRound() follows the hitstop. */
function timeUp() {
  ending = true;
  stop.start(Kit.feel.FEEL.hitstop.heavy);
  fx.flash('#fff');
  Kit.music.stop(0.08);
  if (!timeupQueued) Kit.sound.play('timeup');   // The chime is on the clock already, unless the page was too slow.
}

/** Show the end screen: what still falls turns to sparks, and the bots stand still. */
function finishRound() {
  ending = false;
  for (const item of items) fx.burst(item.x + ITEM_HALF, item.y + ITEM_HALF, KINDS[item.kind].color, 6, 40);
  items = [];
  for (const bot of bots) {
    bot.stun = 0;
    bot.vx = 0;
    Kit.feel.mark(bot);
  }
  mode = 'over';
  overFor = 0;
}

/** Return the bots with the best score. */
function winners() {
  const best = Math.max(...bots.map((bot) => bot.score));
  return bots.filter((bot) => bot.score === best);
}

/** Do one step of the end screen: the result jingle, then the lobby song, then a press to go on. */
function updateOver(dt) {
  const before = overFor;
  overFor += dt;
  for (const bot of bots) bot.squash.update(dt);
  if (before < RESULT_DELAY && overFor >= RESULT_DELAY) {
    Kit.music.play(bots.length > 1 && winners().length > 1 ? 'draw' : 'win');
  }
  if (before < LOBBY_SONG_DELAY && overFor >= LOBBY_SONG_DELAY) Kit.music.play('lobby');
  if (Kit.attract) {
    if (overFor > DEMO_OVER_SECONDS) placeBotsAndPlay();
    return;
  }
  const pressed = Kit.inputs.some((input) => input.mainPressed);
  if (pressed && overFor > OVER_LOCK_SECONDS) {
    Kit.sound.play('select');
    enterReady();
  } else if (overFor > OVER_IDLE_SECONDS) {
    enterReady();
  }
}

/** Start a demo round at once: two bots, no countdown. The main song is silent in a demo, but its clock runs. */
function placeBotsAndPlay() {
  placeBots([true, true]);
  Kit.music.play('main', { fade: 0 });
  startPlay();
}

/** Do one step of the game. */
function update(dt) {
  clock += dt;
  fx.update(dt);
  bots.forEach((bot) => { bot.bump = Math.max(0, bot.bump - dt); });
  clockBump = Math.max(0, clockBump - dt);
  if (mode === 'play' && !ending) updateClock();
  if (stop.update(dt)) return;     // The world stops; the effects, the clock and the music go on.
  if (ending) finishRound();
  if (mode === 'ready') {
    if (Kit.attract) placeBotsAndPlay();
    else if (lobby.update(dt)) enterCount(lobby.joined);
  } else if (mode === 'count') {
    updateCount(dt);
  } else if (mode === 'play') {
    updatePlay(dt);
  } else {
    updateOver(dt);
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

/** Draw a sprite scaled by (sx, sy) around the middle of its bottom edge at (centerX, bottom). */
function drawScaled(rows, palette, centerX, bottom, sx, sy) {
  const width = rows[0].length * SPRITE_SCALE * sx;
  const height = rows.length * SPRITE_SCALE * sy;
  Kit.sprite(ctx, rows, palette, centerX - width / 2, bottom - height, [SPRITE_SCALE * sx, SPRITE_SCALE * sy]);
}

/** Draw a small plus-shaped star of 5 pixels at (x, y). */
function drawTwinkle(x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 1);
  ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 3);
}

/** Draw one bot: squashed, white when just hit, dark with turning stars while stopped. */
function drawBot(bot, alpha) {
  let palette = { b: PLAYER_COLORS[bot.index], c: BOWL_COLORS[bot.index], w: '#fff', k: '#10102a', d: '#2b2b4a' };
  if (bot.stun > 0) palette = { ...palette, b: STUN_COLORS[bot.index], c: '#8c8ca8', w: '#5a5a78' };
  if (bot.hurt > 0) palette = WHITE_BOT;
  const centerX = Kit.feel.drawX(bot, alpha) + BOT_WIDTH / 2;
  drawScaled(BOT, palette, centerX, BOT_Y + BOT_HEIGHT, bot.squash.x, bot.squash.y);
  if (bot.stun <= 0) return;
  for (let i = 0; i < DIZZY_STARS; i++) {
    const angle = clock * DIZZY_TURNS * Math.PI * 2 + (i * Math.PI * 2) / DIZZY_STARS;
    drawTwinkle(centerX + Math.cos(angle) * DIZZY_RADIUS, BOT_Y - DIZZY_LIFT + Math.sin(angle) * 3, '#ffe066');
  }
}

/** Draw the catcher bots and the falling items. */
function drawWorld(alpha) {
  for (const item of items) {
    const kind = KINDS[item.kind];
    Kit.sprite(ctx, kind.rows, kind.palette, Kit.feel.drawX(item, alpha), Kit.feel.drawY(item, alpha), SPRITE_SCALE);
  }
  for (const bot of bots) drawBot(bot, alpha);
}

/** Return the pixels to lift a text that jumps for `bump` seconds after a change. */
function bumpLift(bump) {
  return Math.round(BUMP_PIXELS * Kit.feel.ease.outQuad(bump / BUMP_SECONDS));
}

/** Draw a dark plate behind a HUD text of `width` at (x, y) with `align`, so that falling items do not cut it. */
function hudPlate(x, y, width, align) {
  const left = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
  ctx.fillStyle = 'rgb(11 11 42 / 75%)';
  ctx.fillRect(Math.round(left) - 3, y - 4, Math.round(width) + 6, 22);
}

/** Draw the scores and the clock. */
function drawHud() {
  bots.forEach((bot) => {
    const right = bot.index === 1;
    const color = bot.bump > BUMP_SECONDS / 2 ? '#fff' : PLAYER_COLORS[bot.index];
    const label = `P${bot.index + 1} ${bot.score}`;
    hudPlate(right ? Kit.WIDTH - 8 : 8, 6, Kit.textWidth(label, 2), right ? 'right' : 'left');
    Kit.text(ctx, label, right ? Kit.WIDTH - 8 : 8, 6 - bumpLift(bot.bump),
      { color, scale: 2, align: right ? 'right' : 'left', shadow: '#000' });
  });
  const seconds = Math.max(0, Math.ceil(timeLeft()));
  hudPlate(Kit.WIDTH / 2, 6, Kit.textWidth(seconds, 2), 'center');
  Kit.text(ctx, seconds, Kit.WIDTH / 2, 6 - bumpLift(clockBump),
    { color: seconds <= LAST_SECONDS ? '#ff5a5a' : '#fff', scale: 2, align: 'center', shadow: '#000' });
}

/** Draw the countdown number, or "GO!" at the start of a round. */
function drawCount() {
  let word = null;
  let age = 0;
  const beat = Kit.music.beat;
  // The main song is the current song from the moment it is on the clock, one beat before the end of the count.
  let counted = -1;
  if (beat !== null && Kit.music.playing === 'countdown') counted = beat / BEATS_PER_SECOND;
  else if (beat !== null && beat < 0) counted = COUNT_SECONDS + beat / BEATS_PER_SECOND;
  if (mode === 'count' && counted >= 0) {
    const index = Math.min(COUNT_SECONDS - 1, Math.floor(counted));
    word = String(COUNT_SECONDS - index);
    age = counted - index;
  } else if (mode === 'play' && !Kit.attract && elapsed < GO_SECONDS) {
    word = 'GO!';
    age = elapsed;
  }
  if (!word) return;
  const drop = Math.round(10 * (1 - Kit.feel.ease.outBack(Kit.feel.clamp(age / 0.25, 0, 1))));
  Kit.text(ctx, word, Kit.WIDTH / 2, 56 - drop, { color: '#ffcf3f', scale: 5, align: 'center', shadow: '#7a2f7c' });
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

/** Draw the end of a round: "TIME!", then the winner or the score of one player. */
function drawOver() {
  const drop = (since) => Math.round(8 * (1 - Kit.feel.ease.outBack(Kit.feel.clamp(since / 0.3, 0, 1))));
  Kit.text(ctx, 'TIME!', Kit.WIDTH / 2, 44 - drop(overFor), { color: '#fff', scale: 2, align: 'center', shadow: '#000' });
  if (overFor < RESULT_DELAY) return;
  const best = winners();
  let line = `SCORE ${best[0].score}`;
  let color = '#ffcf3f';
  if (bots.length > 1 && best.length > 1) line = 'DRAW!';
  else if (bots.length > 1) { line = `P${best[0].index + 1} WINS!`; color = PLAYER_COLORS[best[0].index]; }
  Kit.text(ctx, line, Kit.WIDTH / 2, 68 - drop(overFor - RESULT_DELAY), { color, scale: 4, align: 'center', shadow: '#000' });
  if (!Kit.attract && overFor > OVER_LOCK_SECONDS && Math.floor(clock * 2.5) % 2 === 0) {
    Kit.control(ctx, Kit.WIDTH / 2, 104, { buttons: [Kit.BUTTON.main], text: 'PLAY AGAIN', align: 'center' });
  }
}

/** Draw one frame; `alpha` is how far the time is between the last step and the next. */
function draw(alpha) {
  ctx.save();
  ctx.translate(...fx.offset());
  drawBackdrop();
  if (mode !== 'ready') drawWorld(alpha);
  fx.draw(ctx);
  ctx.restore();
  if (mode === 'ready') drawReady();
  else drawHud();
  drawCount();
  if (mode === 'over') drawOver();
}

enterReady();
Kit.run(update, draw);
