// Gamepad Test: shows what the kiosk reads from each player's gamepad, in
// player order. Each of the four panels is one player; a button that is down
// is lit on the drawing of the gamepad, and the sticks move. Use it to find
// which gamepad is which player and to find a button table that is wrong.

const PANEL_WIDTH = 150;
const PANEL_HEIGHT = 72;
const PANEL_X = [6, 164];
const PANEL_Y = [26, 102];
const NAME_LENGTH = 14;             // Characters of the gamepad name that fit beside "PLAYER 1".
const DOWN_LENGTH = 24;             // Characters of button names that fit in a panel.
const STICK_TRAVEL = 3;             // How far a stick moves on the drawing, in game pixels.
const PLAYER_COLORS = ['#5ab0ff', '#ff7fb0', '#ffd23f', '#6be36b'];
const OFF = '#3a4166';
const LIT = '#ffffff';
// The buttons of the "standard" mapping, by index.
const BUTTON = { a: 0, b: 1, x: 2, y: 3, l1: 4, r1: 5, l2: 6, r2: 7, select: 8, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15, home: 16 };
const FACE_COLORS = { a: '#6be36b', b: '#ff5a5a', x: '#5ab0ff', y: '#ffd23f' };

const ctx = Kit.screen();

/** Draw the gamepad of one player. (x, y) is the top left corner of its body. */
function drawPad(pad, x, y) {
  const down = (name) => Boolean(pad.buttons[BUTTON[name]] && pad.buttons[BUTTON[name]].pressed);
  const rect = (name, left, top, width, height, color = LIT) => {
    ctx.fillStyle = down(name) ? color : OFF;
    ctx.fillRect(x + left, y + top, width, height);
  };
  // Shoulder buttons: L2 and R2 above L1 and R1.
  rect('l2', 8, 0, 18, 3);
  rect('r2', 70, 0, 18, 3);
  rect('l1', 6, 4, 22, 3);
  rect('r1', 68, 4, 22, 3);
  ctx.fillStyle = '#1b2040';
  ctx.fillRect(x + 2, y + 8, 92, 30);
  ctx.fillRect(x, y + 10, 96, 26);
  // D-pad.
  rect('up', 14, 12, 6, 6);
  rect('left', 8, 18, 6, 6);
  rect('right', 20, 18, 6, 6);
  rect('down', 14, 24, 6, 6);
  ctx.fillStyle = OFF;
  ctx.fillRect(x + 14, y + 18, 6, 6);
  // Select, Home, Start.
  rect('select', 36, 14, 7, 3);
  rect('home', 46, 13, 4, 4, '#ffd23f');
  rect('start', 53, 14, 7, 3);
  // Face buttons: Y at the top, A at the bottom.
  const face = [['y', 79, 14], ['x', 72, 21], ['b', 86, 21], ['a', 79, 28]];
  face.forEach(([name, cx, cy]) => Kit.disc(ctx, x + cx, y + cy, 3, down(name) ? FACE_COLORS[name] : OFF));
  // Sticks: each moves with its two axes and lights when it is pressed.
  [['l3', 37, 28, 0], ['r3', 59, 28, 2]].forEach(([name, cx, cy, axis]) => {
    Kit.disc(ctx, x + cx, y + cy, 5, '#0d1026');
    const dx = Math.round((pad.axes[axis] || 0) * STICK_TRAVEL);
    const dy = Math.round((pad.axes[axis + 1] || 0) * STICK_TRAVEL);
    Kit.disc(ctx, x + cx + dx, y + cy + dy, 3, down(name) ? LIT : '#7d86b8');
  });
}

/** Draw the panel of one player. */
function drawPanel(pad, player) {
  const x = PANEL_X[player % 2];
  const y = PANEL_Y[Math.floor(player / 2)];
  const color = PLAYER_COLORS[player];
  ctx.fillStyle = pad ? color : '#2a2f4a';
  ctx.fillRect(x, y, PANEL_WIDTH, PANEL_HEIGHT);
  ctx.fillStyle = '#12152a';
  ctx.fillRect(x + 1, y + 1, PANEL_WIDTH - 2, PANEL_HEIGHT - 2);
  Kit.text(ctx, `PLAYER ${player + 1}`, x + 6, y + 5, { color: pad ? color : '#5d6694' });
  if (!pad) {
    Kit.text(ctx, 'NO GAMEPAD', x + PANEL_WIDTH / 2, y + 32, { color: '#5d6694', align: 'center' });
    return;
  }
  // The kiosk adds "(Player N)" to the name; the panel shows the number already.
  const name = pad.id.replace(/ \(Player \d\)$/, '');
  Kit.text(ctx, name.slice(0, NAME_LENGTH), x + PANEL_WIDTH - 6, y + 5, { color: '#9aa0bd', align: 'right' });
  drawPad(pad, x + (PANEL_WIDTH - 96) / 2, y + 17);
  const names = Object.keys(BUTTON).filter((key) => pad.buttons[BUTTON[key]] && pad.buttons[BUTTON[key]].pressed);
  Kit.text(ctx, names.join(' ').slice(0, DOWN_LENGTH), x + PANEL_WIDTH / 2, y + 60, { color: LIT, align: 'center' });
}

/** Draw one frame. */
function draw() {
  ctx.fillStyle = '#0a0c1a';
  ctx.fillRect(0, 0, Kit.WIDTH, Kit.HEIGHT);
  Kit.text(ctx, 'GAMEPAD TEST', 6, 6, { color: '#5ab0ff', scale: 2, shadow: '#16335a' });
  Kit.text(ctx, 'PRESS BUTTONS. THE PANEL', Kit.WIDTH - 6, 4, { color: '#9aa0bd', align: 'right' });
  Kit.text(ctx, 'NUMBER IS THE PLAYER NUMBER', Kit.WIDTH - 6, 14, { color: '#9aa0bd', align: 'right' });
  const pads = navigator.getGamepads();
  for (let player = 0; player < 4; player++) drawPanel(pads[player] || null, player);
}

Kit.run(() => {}, draw);
