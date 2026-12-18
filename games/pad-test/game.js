// Gamepad Test: shows what the kiosk reads from each player's control panel,
// in player order. Each of the four boxes is one player. The box shows the
// map of the panel: a button that is down is lit on the map, and the stick
// shows its direction. Below the map are the index numbers of the buttons
// that are down, as a game reads them. Use it to find which panel is which
// player, and to make sure that each button is at its position on the map
// (config/pads.json moves buttons that are not).

const BOX_WIDTH = 150;
const BOX_HEIGHT = 72;
const BOX_X = [6, 164];
const BOX_Y = [26, 102];
const MAP_SCALE = 3;                // The map is three times its smallest size.
const NAME_LENGTH = 14;             // Characters of the gamepad name that fit beside "PLAYER 1".
const INDEX_LENGTH = 22;            // Characters of index numbers that fit in a box.
const STICK_DEADZONE = 0.4;         // A stick must move this far to be a direction.
const STICK_BUTTONS = { up: 12, down: 13, left: 14, right: 15 };
const QUIET = '#5d6694';

const ctx = Kit.screen();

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

/** Draw the box of one player. `player` is 1 for Player 1. */
function drawBox(pad, player) {
  const x = BOX_X[(player - 1) % 2];
  const y = BOX_Y[Math.floor((player - 1) / 2)];
  const color = Kit.playerColor(player);
  ctx.fillStyle = pad ? color : '#2a2f4a';
  ctx.fillRect(x, y, BOX_WIDTH, BOX_HEIGHT);
  ctx.fillStyle = '#12152a';
  ctx.fillRect(x + 1, y + 1, BOX_WIDTH - 2, BOX_HEIGHT - 2);
  Kit.text(ctx, `PLAYER ${player}`, x + 6, y + 5, { color: pad ? color : QUIET });
  if (!pad) {
    Kit.text(ctx, 'NOT CONNECTED', x + BOX_WIDTH / 2, y + 32, { color: QUIET, align: 'center' });
    return;
  }
  // The kiosk adds "(Player N)" to the name; the box shows the number already.
  const name = pad.id.replace(/ \(Player \d\)$/, '');
  Kit.text(ctx, name.slice(0, NAME_LENGTH), x + BOX_WIDTH - 6, y + 5, { color: '#9aa0bd', align: 'right' });

  const pressed = pad.buttons.map((button, index) => (button.pressed ? index : -1)).filter((index) => index >= 0);
  const directions = stickDirections(pad);
  if (Kit.panel) {
    const mapX = x + Math.round((BOX_WIDTH - Kit.MAP_WIDTH * MAP_SCALE) / 2);
    const mapY = y + 15;
    Kit.panel.draw(ctx, mapX, mapY, { buttons: pressed, stick: directions, player, scale: MAP_SCALE });
  }
  const buttons = pressed.filter((index) => !Object.values(STICK_BUTTONS).includes(index));
  const line = [...buttons, ...directions].join(' ');
  Kit.text(ctx, line.slice(0, INDEX_LENGTH), x + BOX_WIDTH / 2, y + 61, { color: '#ffffff', align: 'center' });
}

/** Draw one frame. */
function draw() {
  ctx.fillStyle = '#0a0c1a';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  Kit.text(ctx, 'GAMEPAD TEST', 6, 6, { color: '#5ab0ff', scale: 2, shadow: '#16335a' });
  Kit.text(ctx, 'PRESS EACH BUTTON.', Kit.WIDTH - 6, 4, { color: '#9aa0bd', align: 'right' });
  Kit.text(ctx, 'IT LIGHTS ON THE MAP', Kit.WIDTH - 6, 14, { color: '#9aa0bd', align: 'right' });
  const pads = navigator.getGamepads();
  for (let player = 1; player <= 4; player++) drawBox(pads[player - 1] || null, player);
}

Kit.run(() => {}, draw);
