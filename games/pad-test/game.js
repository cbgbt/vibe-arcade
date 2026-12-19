// Gamepad Test: shows what the kiosk reads from each player's control panel,
// in player order, and checks the sound of the cabinet.
//
// In cabinet view, each box shows one player’s panel:
// a button that is down is lit on the map, and the stick shows its
// direction. Below the map are the index numbers of the buttons that are
// down, as a game reads them. Use it to find which panel is which player,
// and to make sure that each button is at its position on the map
// (config/pads.json moves buttons that are not).
//
// The sound check (sound.js) proves the audio path: six buttons play the
// reference effect of each level class, from the quietest to the loudest;
// one button goes through the songs (the reference song at the music level,
// then the song that uses each part of the song format, then silence); one
// plays a tone in the left speaker only, then in the right speaker only.

const TITLE_X = 50;            // Left edge of the title, in game pixels: clear of the kiosk's corner hint.
const BOX_WIDTH = 150;
const BOX_HEIGHT = 54;
const BOX_X = [6, 164];
const BOX_Y = [22, 79];
const MAP_SCALE = 2;                // The map is two times its smallest size.
const NAME_LENGTH = 14;             // Characters of the gamepad name that fit beside "PLAYER 1".
const INDEX_LENGTH = 22;            // Characters of index numbers that fit in a box.
const STICK_DEADZONE = 0.4;         // A stick must move this far to be a direction.
const STICK_BUTTONS = { up: 12, down: 13, left: 14, right: 15 };
const QUIET = '#5d6694';
const LIT_SECONDS = 0.4;            // A sound check word is lit this long after its button.
const CHECK_TITLE_Y = 137;
const CHECK_ROWS_Y = [148, 165];
const CHECK_COLUMN_X = [8, 86, 164, 242];
const SPEAKER_GAP = 0.8;            // s from the left tone to the right tone.
const SONGS = ['check', 'groove'];  // The SONG button plays these in turn, then stops.
const SONG_WORDS = { check: 'THE REFERENCE SONG PLAYS', groove: 'THE FEATURE SONG PLAYS' };
// The sound check, in the shape of the panel: the top row is buttons 2, 3, 4
// and 8, the bottom row is 0, 1, 5 and 9. The classes go from the quietest
// (top left) to the loudest (bottom, third).
const CHECKS = [
  { button: 2, word: 'TEXTURE', effect: 'texture' },
  { button: 3, word: 'UI', effect: 'ui' },
  { button: 4, word: 'ACTION', effect: 'action' },
  { button: 8, word: 'SONG', song: true },
  { button: 0, word: 'REWARD', effect: 'reward' },
  { button: 1, word: 'IMPACT', effect: 'impact' },
  { button: 5, word: 'BIG', effect: 'big' },
  { button: 9, word: 'SPEAKERS', speakers: true },
];

const ctx = Kit.screen();
const lit = CHECKS.map(() => 0);    // Seconds that each sound check word stays lit.
let rightIn = 0;                    // Seconds until the right tone of the speaker check; 0: none waits.
let song = -1;                      // The index in SONGS of the song that plays, or -1.

/** Return the directions of the stick of `pad`: from the d-pad buttons or the left stick. */
function stickDirections(pad) {
  const down = (name) => Boolean(pad.buttons[STICK_BUTTONS[name]] && pad.buttons[STICK_BUTTONS[name]].pressed);
  const [x = 0, y = 0] = pad.axes;
  const directions = [];
  if (down('left') || x < -STICK_DEADZONE) directions.push('left');
  if (down('right') || x > STICK_DEADZONE) directions.push('right');
  if (down('up') || y < -STICK_DEADZONE) directions.push('up');
  if (down('down') || y > STICK_DEADZONE) directions.push('down');
  return directions;
}

/** Do one step: play the sound check of each button that went down. */
function update(dt) {
  CHECKS.forEach((check, index) => {
    lit[index] = Math.max(0, lit[index] - dt);
    if (!Kit.inputs.some((input) => input.pressed[check.button])) return;
    lit[index] = LIT_SECONDS;
    if (check.effect) Kit.sound.play(check.effect);
    else if (check.speakers) {
      Kit.sound.play('speaker', { pan: -1 });
      rightIn = SPEAKER_GAP;
    } else {
      song = Kit.music.playing ? song + 1 : 0;
      if (song < SONGS.length) Kit.music.play(SONGS[song]);
      else { song = -1; Kit.music.stop(); }
    }
  });
  if (rightIn > 0 && (rightIn -= dt) <= 0) Kit.sound.play('speaker', { pan: 1 });
}

/** Show active controls at their primary keyboard positions, including presses from alternative keys. */
function drawKeys(x, y, player, held, color) {
  const rows = [[null, 12], [14, 13, 15], [2, 3, 4], [0, 1, 5]];
  rows.forEach((row, r) => row.forEach((button, col) => {
    if (button === null) return;
    const left = x + (r < 2 ? 15 : 85) + col * 17;
    const top = y + 15 + (r % 2) * 16;
    const [key] = ArcadeKeys.hint(player, [button]);
    ctx.fillStyle = held[button] ? color : '#303854';
    ctx.fillRect(left, top, 15, 14);
    Kit.text(ctx, key.replace('Num', ''), left + 7, top + 4, { align: 'center', color: held[button] ? '#12152a' : '#fff' });
  }));
}

/** Draw the box of one player. `player` is 1 for Player 1. */
function drawBox(pad, held, player) {
  const x = BOX_X[(player - 1) % 2];
  const y = BOX_Y[Math.floor((player - 1) / 2)];
  const color = Kit.playerColor(player);
  const keyboard = ArcadeKeys.player && player <= 2;
  ctx.fillStyle = pad || keyboard ? color : '#2a2f4a';
  ctx.fillRect(x, y, BOX_WIDTH, BOX_HEIGHT);
  ctx.fillStyle = '#12152a';
  ctx.fillRect(x + 1, y + 1, BOX_WIDTH - 2, BOX_HEIGHT - 2);
  Kit.text(ctx, `PLAYER ${player}`, x + 6, y + 5, { color: pad || keyboard ? color : QUIET });
  if (keyboard) {
    Kit.text(ctx, player === 2 ? 'ARROWS + NUMPAD' : 'QWERTY', x + BOX_WIDTH - 6, y + 5, { color: '#9aa0bd', align: 'right' });
    drawKeys(x, y, player, held, color);
    return;
  }
  if (!pad) {
    Kit.text(ctx, 'NOT CONNECTED', x + BOX_WIDTH / 2, y + 27, { color: QUIET, align: 'center' });
    return;
  }
  // The kiosk adds "(Player N)" to the name; the box shows the number already.
  const name = pad.id.replace(/ \(Player \d\)$/, '');
  Kit.text(ctx, name.slice(0, NAME_LENGTH), x + BOX_WIDTH - 6, y + 5, { color: '#9aa0bd', align: 'right' });

  // The kit's state of the buttons: a short press shows for at least one step.
  const pressed = held.map((down, index) => (down ? index : -1)).filter((index) => index >= 0);
  const directions = stickDirections(pad);
  if (Kit.panel) {
    const mapX = x + Math.round((BOX_WIDTH - Kit.MAP_WIDTH * MAP_SCALE) / 2);
    Kit.panel.draw(ctx, mapX, y + 14, { buttons: pressed, stick: directions, player, scale: MAP_SCALE });
  }
  const buttons = pressed.filter((index) => !Object.values(STICK_BUTTONS).includes(index));
  const line = [...buttons, ...directions].join(' ');
  Kit.text(ctx, line.slice(0, INDEX_LENGTH), x + BOX_WIDTH / 2, y + 44, { color: '#ffffff', align: 'center' });
}

/** Draw the sound check: the panel map of each button and the sound it plays. */
function drawSoundCheck() {
  Kit.text(ctx, 'SOUND CHECK', 8, CHECK_TITLE_Y, { color: '#5ab0ff' });
  const playing = Kit.music.playing;
  Kit.text(ctx, playing ? SONG_WORDS[playing] : 'ONE SOUND FOR EACH BUTTON', Kit.WIDTH - 8, CHECK_TITLE_Y, { color: '#9aa0bd', align: 'right' });
  CHECKS.forEach((check, index) => {
    const on = lit[index] > 0 || (check.song && playing) || (check.speakers && rightIn > 0);
    Kit.control(ctx, CHECK_COLUMN_X[index % 4], CHECK_ROWS_Y[Math.floor(index / 4)], {
      buttons: [check.button], text: check.word, scale: 1, color: on ? '#ffcf3f' : '#d8dcf0',
    });
  });
}

/** Draw one frame. */
function draw() {
  ctx.fillStyle = '#0a0c1a';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  // The title starts right of the top-left corner: the kiosk shows its exit hint there (docs/game-standard.md).
  Kit.text(ctx, 'GAMEPAD TEST', TITLE_X, 5, { color: '#5ab0ff', scale: 2, shadow: '#16335a' });
  Kit.text(ctx, 'PRESS EACH BUTTON.', Kit.WIDTH - 6, 3, { color: '#9aa0bd', align: 'right' });
  Kit.text(ctx, ArcadeKeys.player ? '8: SONG  9: SPEAKERS' : 'IT LIGHTS ON THE MAP', Kit.WIDTH - 6, 12, { color: '#9aa0bd', align: 'right' });
  for (let player = 1; player <= 4; player++) {
    const input = Kit.inputs[player - 1];
    drawBox(input.pad, input.buttons, player);
  }
  drawSoundCheck();
}

Kit.run(update, draw);
