// Gamepad Test: shows what the kiosk reads from each player's control panel,
// in player order, and checks the sound of the cabinet.
//
// Each of the four boxes is one player. The box shows the map of the panel:
// a button that is down is lit on the map, and the stick shows its
// direction. Below the map are the index numbers of the buttons that are
// down, as a game reads them. Use it to find which panel is which player,
// and to make sure that each button is at its position on the map
// (config/pads.json moves buttons that are not).
//
// The sound check (sound.js) proves the audio path: each of the six buttons
// plays the reference effect of one level class, or starts and stops the
// reference song at the music level; the two buttons above the stick play
// a tone in the left speaker only and in the right speaker only.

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
const SPEAKER_PAN = { left: -1, right: 1 };
// The sound check, in the shape of the panel: the top row is buttons 2, 3, 4
// and 8, the bottom row is 0, 1, 5 and 9.
const CHECKS = [
  { button: 2, word: 'UI', effect: 'ui' },
  { button: 3, word: 'REWARD', effect: 'reward' },
  { button: 4, word: 'SONG', song: 'check' },
  { button: 8, word: 'LEFT', effect: 'speaker', pan: SPEAKER_PAN.left },
  { button: 0, word: 'ACTION', effect: 'action' },
  { button: 1, word: 'IMPACT', effect: 'impact' },
  { button: 5, word: 'BIG', effect: 'big' },
  { button: 9, word: 'RIGHT', effect: 'speaker', pan: SPEAKER_PAN.right },
];

const ctx = Kit.screen();
const lit = CHECKS.map(() => 0);    // Seconds that each sound check word stays lit.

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
    if (check.effect) Kit.sound.play(check.effect, { pan: check.pan });
    else if (Kit.music.playing) Kit.music.stop();
    else Kit.music.play(check.song);
  });
}

/** Draw the box of one player. `player` is 1 for Player 1. */
function drawBox(pad, held, player) {
  const x = BOX_X[(player - 1) % 2];
  const y = BOX_Y[Math.floor((player - 1) / 2)];
  const color = Kit.playerColor(player);
  ctx.fillStyle = pad ? color : '#2a2f4a';
  ctx.fillRect(x, y, BOX_WIDTH, BOX_HEIGHT);
  ctx.fillStyle = '#12152a';
  ctx.fillRect(x + 1, y + 1, BOX_WIDTH - 2, BOX_HEIGHT - 2);
  Kit.text(ctx, `PLAYER ${player}`, x + 6, y + 5, { color: pad ? color : QUIET });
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
  const song = Kit.music.playing ? 'THE SONG PLAYS' : 'ONE SOUND FOR EACH BUTTON';
  Kit.text(ctx, song, Kit.WIDTH - 8, CHECK_TITLE_Y, { color: '#9aa0bd', align: 'right' });
  CHECKS.forEach((check, index) => {
    const on = lit[index] > 0 || (check.song && Kit.music.playing);
    Kit.control(ctx, CHECK_COLUMN_X[index % 4], CHECK_ROWS_Y[Math.floor(index / 4)], {
      buttons: [check.button], text: check.word, scale: 1, color: on ? '#ffcf3f' : '#d8dcf0',
    });
  });
}

/** Draw one frame. */
function draw() {
  ctx.fillStyle = '#0a0c1a';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  Kit.text(ctx, 'GAMEPAD TEST', 6, 5, { color: '#5ab0ff', scale: 2, shadow: '#16335a' });
  Kit.text(ctx, 'PRESS EACH BUTTON.', Kit.WIDTH - 6, 3, { color: '#9aa0bd', align: 'right' });
  Kit.text(ctx, 'IT LIGHTS ON THE MAP', Kit.WIDTH - 6, 12, { color: '#9aa0bd', align: 'right' });
  for (let player = 1; player <= 4; player++) {
    const input = Kit.inputs[player - 1];
    drawBox(input.pad, input.buttons, player);
  }
  drawSoundCheck();
}

Kit.run(update, draw);
