// kit.js: the base that this game stands on.
//
// It gives the game a low-resolution screen that fills the window with sharp
// pixels, a pixel font, the players' input (gamepads, and a keyboard for a
// test on a computer), the join lobby, the map of the control panel beside a
// word (Kit.control), small effects, and the fixed-step frame loop.
// kit-audio.js, kit-feel.js and arcade-keys.js load before
// this file. The source of the kit is games/.kit/; scripts/sync-kit.sh
// copies it into each game folder, because a game folder must work alone
// (docs/game-standard.md). Change the kit in games/.kit/ only.
(() => {
  const Kit = (globalThis.Kit = globalThis.Kit || {});
  if (!Kit.sound || !Kit.feel) throw new Error('kit.js: load kit-audio.js and kit-feel.js before kit.js');
  const WIDTH = 320;            // The screen in game pixels: 16:9.
  const HEIGHT = 180;
  const STEP = 1 / 60;          // The game moves in steps of this many seconds.
  const STICK_DEADZONE = 0.4;   // A stick must move this far to be a direction.
  const LOBBY_SECONDS = 3;      // Time from the last join to the start.
  const MAX_PLAYERS = 4;
  // Button 0 is the main action: the bottom left of the six buttons of a panel.
  const BUTTON = { main: 0, up: 12, down: 13, left: 14, right: 15 };

  // The kiosk gives each page the map of the control panel (panel.js). It is
  // absent when the page is opened as a file, without the kiosk server.
  const panel = (navigator.arcade && navigator.arcade.panel) || null;
  const MAP_WIDTH = panel ? panel.WIDTH : 25;     // The panel map in cells.
  const MAP_HEIGHT = panel ? panel.HEIGHT : 14;
  const CONTROL_SCALE = 2;      // Game pixels for one cell of the map, and the size of its word.
  const MAP_GAP = 3;            // Space between the map and its word, in cells.
  const CONTROL_GAP = 16;       // Space between two controls in one row.
  // The color of each player is the color of that player's panel on the cabinet.
  const PLAYER_COLORS = ['#4aa8ff', '#ffcf3f', '#ff4fa3', '#4be3a0'];

  /** True when the menu shows this game as a demo: the game plays itself. */
  const attract = Boolean(navigator.arcade && navigator.arcade.attract);

  // ------------------------------------------------------------- screen

  /** Make the game screen, put it in the page, and return its 2D context. */
  function screen() {
    const style = document.createElement('style');
    style.textContent = `
      html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
      canvas { position: fixed; inset: 0; margin: auto; image-rendering: pixelated;
               width: min(100vw, 100vh * 16 / 9); height: min(100vh, 100vw * 9 / 16); }`;
    document.head.append(style);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    document.body.append(canvas);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  // ------------------------------------------------------------- font

  // Each glyph is 5 x 7 pixels: seven rows, '#' is a lit pixel.
  const GLYPHS = {
    '↵': '..... ....# ....# .#..# ##### .#... .....',
    '↑': '..#.. .###. #.#.# ..#.. ..#.. ..#.. ..#..',
    '↓': '..#.. ..#.. ..#.. ..#.. #.#.# .###. ..#..',
    '←': '..... ..#.. .#... ##### .#... ..#.. .....',
    '→': '..... ..#.. ...#. ##### ...#. ..#.. .....',
    A: '.###. #...# #...# ##### #...# #...# #...#',
    B: '####. #...# #...# ####. #...# #...# ####.',
    C: '.###. #...# #.... #.... #.... #...# .###.',
    D: '####. #...# #...# #...# #...# #...# ####.',
    E: '##### #.... #.... ####. #.... #.... #####',
    F: '##### #.... #.... ####. #.... #.... #....',
    G: '.###. #...# #.... #.### #...# #...# .###.',
    H: '#...# #...# #...# ##### #...# #...# #...#',
    I: '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
    J: '..### ...#. ...#. ...#. ...#. #..#. .##..',
    K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
    L: '#.... #.... #.... #.... #.... #.... #####',
    M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
    N: '#...# ##..# #.#.# #..## #...# #...# #...#',
    O: '.###. #...# #...# #...# #...# #...# .###.',
    P: '####. #...# #...# ####. #.... #.... #....',
    Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
    R: '####. #...# #...# ####. #.#.. #..#. #...#',
    S: '.#### #.... #.... .###. ....# ....# ####.',
    T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    U: '#...# #...# #...# #...# #...# #...# .###.',
    V: '#...# #...# #...# #...# #...# .#.#. ..#..',
    W: '#...# #...# #...# #.#.# #.#.# ##.## #...#',
    X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
    Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
    Z: '##### ....# ...#. ..#.. .#... #.... #####',
    0: '.###. #...# #...# #.#.# #...# #...# .###.',   // A dot in the middle: not O, and not the Ø of a slash.
    1: '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
    2: '.###. #...# ....# ...#. ..#.. .#... #####',
    3: '####. ....# ....# .###. ....# ....# ####.',
    4: '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
    5: '##### #.... ####. ....# ....# #...# .###.',
    6: '.###. #.... #.... ####. #...# #...# .###.',
    7: '##### ....# ...#. ..#.. .#... .#... .#...',
    8: '.###. #...# #...# .###. #...# #...# .###.',
    9: '.###. #...# #...# .#### ....# ....# .###.',
    '.': '..... ..... ..... ..... ..... .##.. .##..',
    ',': '..... ..... ..... ..... .##.. ..#.. .#...',
    '!': '..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..',
    '?': '.###. #...# ....# ...#. ..#.. ..... ..#..',
    ':': '..... .##.. .##.. ..... .##.. .##.. .....',
    '-': '..... ..... ..... .###. ..... ..... .....',
    '+': '..... ..#.. ..#.. ##### ..#.. ..#.. .....',
    '/': '....# ....# ...#. ..#.. .#... #.... #....',
    "'": '..#.. ..#.. .#... ..... ..... ..... .....',
    '<': '...#. ..#.. .#... #.... .#... ..#.. ...#.',
    '>': '.#... ..#.. ...#. ....# ...#. ..#.. .#...',
    '*': '..... ..#.. #.#.# .###. #.#.# ..#.. .....',
    '%': '##..# ##.#. ...#. ..#.. .#... .#.## #..##',
    '(': '...#. ..#.. .#... .#... .#... ..#.. ...#.',
    ')': '.#... ..#.. ...#. ...#. ...#. ..#.. .#...',
  };
  const GLYPH_WIDTH = 5;
  const GLYPH_HEIGHT = 7;
  const GLYPH_ADVANCE = 6;      // Glyph width plus one pixel of space.
  const GLYPH_ROWS = Object.fromEntries(
    Object.entries(GLYPHS).map(([char, rows]) => [char, rows.split(' ')]));

  /** Return the width in game pixels of `string` at `scale`. */
  function textWidth(string, scale = 1) {
    return (String(string).length * GLYPH_ADVANCE - 1) * scale;
  }

  /**
   * Draw `string` in the pixel font. `options`: color, scale (whole number),
   * align ('left', 'center' or 'right' of x), shadow (a color, or none).
   */
  function text(ctx, string, x, y, options = {}) {
    const { color = '#fff', scale = 1, align = 'left', shadow = null } = options;
    const chars = String(string).toUpperCase();
    let left = Math.round(x);
    if (align === 'center') left -= Math.round(textWidth(chars, scale) / 2);
    if (align === 'right') left -= textWidth(chars, scale);
    if (shadow) text(ctx, chars, left + scale, y + scale, { color: shadow, scale });
    ctx.fillStyle = color;
    [...chars].forEach((char, index) => {
      const rows = GLYPH_ROWS[char];
      if (!rows) return;   // A space, or a character the font does not have.
      rows.forEach((row, r) => {
        for (let c = 0; c < GLYPH_WIDTH; c++) {
          if (row[c] === '#') {
            ctx.fillRect(left + (index * GLYPH_ADVANCE + c) * scale, Math.round(y) + r * scale, scale, scale);
          }
        }
      });
    });
  }

  /**
   * Draw a sprite. `rows` are strings; each character is a key of `palette`
   * (a color), and '.' is clear. (x, y) is the top left. `scale` is the size
   * of one sprite pixel: a number, or [x, y] for a squashed or stretched
   * sprite (for example [squash.x * 2, squash.y * 2]). Each sprite pixel
   * covers whole game pixels, so the edges stay sharp and no gaps show.
   * `flip` mirrors the sprite left to right.
   */
  function sprite(ctx, rows, palette, x, y, scale = 1, flip = false) {
    const [sx, sy] = Array.isArray(scale) ? scale : [scale, scale];
    const left = Math.round(x);
    const top = Math.round(y);
    rows.forEach((row, r) => {
      const y0 = top + Math.round(r * sy);
      const y1 = top + Math.round((r + 1) * sy);
      for (let c = 0; c < row.length; c++) {
        const color = palette[row[c]];
        if (!color) continue;
        const column = flip ? row.length - 1 - c : c;
        const x0 = left + Math.round(column * sx);
        const x1 = left + Math.round((column + 1) * sx);
        ctx.fillStyle = color;
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    });
  }

  /** Draw a filled circle with sharp pixel edges. */
  function disc(ctx, x, y, radius, color) {
    const cx = Math.round(x);
    const cy = Math.round(y);
    ctx.fillStyle = color;
    for (let dy = -radius; dy <= radius; dy++) {
      const half = Math.floor(Math.sqrt((radius + 0.5) ** 2 - dy * dy));
      ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
    }
  }

  // ------------------------------------------------------------- controls

  /** Return the color of a player: `player` is 1 for Player 1. */
  function playerColor(player) {
    return panel ? panel.colorOf(player) : PLAYER_COLORS[player - 1] || '#ffffff';
  }

  /** Try a single line, then one key per line. Use the diagram if neither fits. */
  function drawKeyHint(ctx, left, top, scale, color, keys, stick) {
    if (!keys.length) return true;
    const width = MAP_WIDTH * scale;
    const height = MAP_HEIGHT * scale;
    const labels = keys.map((key) => key === 'Enter' && textWidth(key) > width ? '↵' : key);
    const joined = labels.join(stick ? '' : '/');
    const lines = textWidth(joined) <= width ? [joined] : labels;
    const widest = Math.max(...lines.map((line) => textWidth(line)));
    const size = Math.min(scale, Math.floor(width / widest), Math.floor(height / (GLYPH_HEIGHT * lines.length)));
    if (size < 1) return false;
    lines.forEach((line, i) => {
      const y = top + (i + 0.5) * height / lines.length - GLYPH_HEIGHT * size / 2;
      text(ctx, line, left + width / 2, y, { color, scale: size, align: 'center' });
    });
    return true;
  }

  /** Width in game pixels of a control hint and its action word. */
  function controlWidth(options = {}) {
    const { text: word = '', scale = CONTROL_SCALE } = options;
    return MAP_WIDTH * scale + (word ? MAP_GAP * scale + textWidth(word, scale) : 0);
  }

  /**
   * Show an action beside its keyboard hint or cabinet diagram. Both use
   * the same space so switching inputs does not move the action word.
   * `options`: buttons (indexes to light), stick (a direction, a list of
   * directions, 'lr', 'ud' or 'all'), player (1 to 4 for the lit color; leave
   * it out for all players), text (the action), color (of the word), align
   * ('left', 'center' or 'right' of x), scale (game pixels for one cell of
   * the map; the map is MAP_WIDTH x MAP_HEIGHT cells). (x, y) is the top of
   * the map. Return the width that the control used.
   */
  function control(ctx, x, y, options = {}) {
    const { buttons = [], stick, player, text: word = '', color = '#fff', align = 'left', scale = CONTROL_SCALE } = options;
    const width = controlWidth(options);
    let left = Math.round(x);
    if (align === 'center') left -= Math.round(width / 2);
    if (align === 'right') left -= width;
    const top = Math.round(y);
    // A dark plate keeps the map readable on any background.
    ctx.fillStyle = 'rgb(0 0 0 / 55%)';
    ctx.fillRect(left - scale, top - scale, (MAP_WIDTH + 2) * scale, (MAP_HEIGHT + 2) * scale);
    // An all-player action can still have a key when only P1 binds it.
    const keys = ArcadeKeys.player && !attract
      ? ArcadeKeys.hint(player || ArcadeKeys.player, buttons, stick) ?? (!player && ArcadeKeys.hint(1, buttons, stick))
      : null;
    if ((!keys || !drawKeyHint(ctx, left, top, scale, playerColor(player), keys, stick)) && panel) {
      panel.draw(ctx, left, top, { buttons, stick, player, scale });
    }
    if (word) {
      const wordTop = top + Math.floor(((MAP_HEIGHT - GLYPH_HEIGHT) * scale) / 2);
      text(ctx, word, left + (MAP_WIDTH + MAP_GAP) * scale, wordTop, { color, scale, shadow: '#000' });
    }
    return width;
  }

  /**
   * Show some controls side by side, centered on the screen at row `y`.
   * `controls` is a list of the `options` of control().
   */
  function controlRow(ctx, y, controls) {
    const total = controls.reduce((sum, item) => sum + controlWidth(item), 0) + CONTROL_GAP * (controls.length - 1);
    let x = Math.round((WIDTH - total) / 2);
    controls.forEach((item) => { x += control(ctx, x, y, item) + CONTROL_GAP; });
  }

  // ------------------------------------------------------------- input

  const BUTTON_COUNT = 18;      // Indexes of the "standard" gamepad mapping: 0 to 17.
  const keysDown = new Set();

  /**
   * One entry for each player. x and y are -1, 0 or 1. buttons[i] is true
   * while button i is down; pressed[i] is true for the one step after it
   * went down. A press that goes down and up between two steps still shows
   * in pressed. main and mainPressed are buttons[0] and pressed[0]. pad is
   * the gamepad as the kit read it last (null when there is none).
   */
  const inputs = Array.from({ length: MAX_PLAYERS }, () => ({
    x: 0, y: 0, main: false, mainPressed: false, pad: null,
    buttons: new Array(BUTTON_COUNT).fill(false),
    pressed: new Array(BUTTON_COUNT).fill(false),
  }));
  // For each player: the buttons that went down since the last step, and the
  // buttons that were down when the kit last looked.
  const wentDown = inputs.map(() => new Array(BUTTON_COUNT).fill(false));
  const wasDown = inputs.map(() => new Array(BUTTON_COUNT).fill(false));

  addEventListener('keydown', (event) => {
    const key = ArcadeKeys.binding(event.code);
    if (!key || attract || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    Kit.sound.unlock();
    if (event.repeat || keysDown.has(event.code)) return;
    ArcadeKeys.useKeyboard(key.player);
    const player = key.player - 1;
    if (!buttonDown(player, key.button)) wentDown[player][key.button] = true;
    keysDown.add(event.code);
  });
  addEventListener('keyup', (event) => keysDown.delete(event.code));
  addEventListener('blur', () => keysDown.clear());

  /** A player's button stays down until its gamepad button and all bound keys are up. */
  function buttonDown(player, index) {
    if (inputs[player].pad?.buttons[index]?.pressed) return true;
    for (const code of keysDown) {
      const key = ArcadeKeys.binding(code);
      if (key.player === player + 1 && key.button === index) return true;
    }
    return false;
  }

  /**
   * Read the gamepads once a frame and remember each button that went down,
   * so that a step gets it even when the frame has no step (a display above
   * 60 Hz) or the press is shorter than a step.
   */
  function sample() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    if (!attract) ArcadeKeys.observePads(pads);
    let any = false;
    for (let player = 0; player < MAX_PLAYERS; player++) {
      inputs[player].pad = pads[player] || null;
      for (let index = 0; index < BUTTON_COUNT; index++) {
        const down = buttonDown(player, index);
        if (down && !wasDown[player][index]) wentDown[player][index] = true;
        wasDown[player][index] = down;
        any = any || wentDown[player][index];
      }
    }
    if (any) Kit.sound.unlock();
  }

  /** Return -1, 0 or 1 for axis `axis` of `pad`. */
  function stickAxis(pad, axis) {
    return pad && Math.abs(pad.axes[axis]) > STICK_DEADZONE ? Math.sign(pad.axes[axis]) : 0;
  }

  /** Make `inputs` the state of this step: called at the start of each fixed step. */
  function poll() {
    inputs.forEach((input, player) => {
      const { pad } = input;
      for (let index = 0; index < BUTTON_COUNT; index++) {
        input.buttons[index] = wasDown[player][index];
        input.pressed[index] = wentDown[player][index];
        wentDown[player][index] = false;
      }
      const held = input.buttons;
      input.x = (held[BUTTON.right] ? 1 : 0) - (held[BUTTON.left] ? 1 : 0) || stickAxis(pad, 0);
      input.y = (held[BUTTON.down] ? 1 : 0) - (held[BUTTON.up] ? 1 : 0) || stickAxis(pad, 1);
      input.main = held[BUTTON.main];
      input.mainPressed = input.pressed[BUTTON.main];
    });
  }

  // ------------------------------------------------------------- lobby

  /**
   * Make the lobby of the ready screen for up to `max` players. A player
   * joins with the main button (button 0). The game starts a short time after
   * the last join, or immediately when a player who is in presses it again.
   */
  function lobby(max) {
    return {
      joined: Array(max).fill(false),
      seconds: 0,   // Time until the start; counts only when a player is in.
      /** Empty the lobby for the next round. */
      reset() {
        this.joined.fill(false);
        this.seconds = 0;
      },
      /** Do one step. Return true in the step in which the game starts. */
      update(dt) {
        let startNow = false;
        this.joined.forEach((isIn, index) => {
          const pressed = inputs[index].mainPressed;
          if (!pressed) return;
          if (isIn) { startNow = true; return; }
          this.joined[index] = true;
          this.seconds = LOBBY_SECONDS;
          Kit.sound.play('join', { pitch: 2 * index });
        });
        if (!this.joined.includes(true)) return false;
        this.seconds -= dt;
        return startNow || this.seconds <= 0;
      },
    };
  }

  /**
   * Draw the lobby on the ready screen at row `y`: one slot for each player
   * in the player's color, with its join control,
   * and the time until the start, on a dark plate that keeps it readable on
   * any background. The lobby is 62 pixels high; the plate is 2 pixels
   * larger on each side.
   */
  function drawLobby(ctx, state, y) {
    const SLOT_WIDTH = 76;
    const BLINK_MS = 400;
    const PLATE_MARGIN = 2;
    const LOBBY_HEIGHT = 62;
    const mapHeight = MAP_HEIGHT * CONTROL_SCALE;
    const left = WIDTH / 2 - (state.joined.length * SLOT_WIDTH) / 2;
    ctx.fillStyle = 'rgb(6 6 18 / 82%)';
    ctx.fillRect(Math.round(left), y - PLATE_MARGIN - 1, state.joined.length * SLOT_WIDTH, LOBBY_HEIGHT + 2 * PLATE_MARGIN);
    const blinkOn = Math.floor(performance.now() / BLINK_MS) % 2 === 0;
    state.joined.forEach((isIn, index) => {
      const player = index + 1;
      const x = left + SLOT_WIDTH * (index + 0.5);
      const color = playerColor(player);
      text(ctx, `P${player}`, x, y, { color, align: 'center', shadow: '#000' });
      // The button to press goes on and off until the player is in.
      control(ctx, x, y + 11, { buttons: isIn || blinkOn ? [BUTTON.main] : [], player, align: 'center' });
      text(ctx, isIn ? 'READY' : 'JOIN', x, y + 15 + mapHeight, { color: isIn ? color : '#c8cce0', align: 'center', shadow: '#000' });
    });
    if (state.joined.includes(true)) {
      text(ctx, `STARTS IN ${Math.ceil(state.seconds)}`, WIDTH / 2, y + 27 + mapHeight, { color: '#fff', align: 'center', shadow: '#000' });
    }
  }

  // ------------------------------------------------------------- effects

  /**
   * Make a set of effects: particles, text that floats up, screen shake and
   * a flash. Call update(dt) in each step (also in a hitstop, so that the
   * effects move while the world stops), offset() for the shake when the
   * world is drawn, and draw(ctx).
   */
  function effects() {
    const PARTICLE_GRAVITY = 160;
    const POP_SECONDS = 0.8;
    const POP_RISE = 22;        // Game pixels per second.
    let particles = [];
    let pops = [];
    const shaker = Kit.feel.shake();
    const flasher = Kit.feel.flash();
    const offsetPair = [0, 0];
    return {
      /** Throw `count` square particles from (x, y). */
      burst(x, y, color, count = 10, speed = 70) {
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const v = speed * (0.3 + Math.random() * 0.7);
          particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * 0.4,
                           life: 0.3 + Math.random() * 0.4, color });
        }
      },
      /** Show `string` at (x, y); it floats up and goes. `options`: scale (whole number, 1 by default). */
      pop(string, x, y, color, options = {}) {
        pops.push({ string, x, y, color, scale: options.scale || 1, life: POP_SECONDS });
      },
      /** Shake the screen by about `pixels` (Kit.feel.FEEL.shake.max at most). */
      shake(pixels) {
        shaker.add(pixels);
      },
      /** Flash the whole screen in `color` (see Kit.feel.flash). */
      flash(color, seconds) {
        flasher.start(color, seconds);
      },
      /** Remove all effects, for a new round. */
      clear() {
        particles = [];
        pops = [];
        shaker.clear();
        flasher.clear();
      },
      /** Do one step. */
      update(dt) {
        particles.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += PARTICLE_GRAVITY * dt; p.life -= dt; });
        particles = particles.filter((p) => p.life > 0);
        pops.forEach((p) => { p.y -= POP_RISE * dt; p.life -= dt; });
        pops = pops.filter((p) => p.life > 0);
        shaker.update(dt);
        flasher.update(dt);
      },
      /** The shake offset of this step, for ctx.translate(...offset()). */
      offset() {
        offsetPair[0] = shaker.x;
        offsetPair[1] = shaker.y;
        return offsetPair;
      },
      /** Draw the particles, the texts and the flash. */
      draw(ctx) {
        particles.forEach((p) => { ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); });
        pops.forEach((p) => text(ctx, p.string, p.x, p.y, { color: p.color, scale: p.scale, align: 'center', shadow: '#000' }));
        flasher.draw(ctx, WIDTH, HEIGHT);
      },
    };
  }

  // ------------------------------------------------------------- loop

  const MAX_FRAME = 0.25;       // s: a longer frame (a hidden page) counts as this long.
  const MAX_STEPS = 5;          // Steps in one frame at most; the rest of the time is dropped.
  const SNAP = 0.002;           // s: a frame this near a whole number of steps counts as exact.

  /**
   * Run the game: call update(dt) in fixed steps of STEP seconds and
   * draw(alpha) once a frame. alpha (0 to 1) is how far the time is between
   * the last step and the next; Kit.feel.drawX() uses it to draw a moving
   * body smoothly on a display that is not 60 Hz.
   * A frame within SNAP of a whole number of steps counts as exact, so that
   * a 60 Hz display gets one step in each frame and not 0 or 2 at random.
   * A slow frame runs MAX_STEPS steps at most, so that a slow computer
   * slows the game and does not fall further behind.
   * A demo draws every second frame, to leave the processor to the menu.
   */
  function run(update, draw) {
    let last = null;
    let owed = 0;
    let frame = 0;
    function tick(now) {
      const elapsed = last === null ? STEP : Math.min(MAX_FRAME, (now - last) / 1000);
      last = now;
      const whole = Math.round(elapsed / STEP);
      owed += whole >= 1 && Math.abs(elapsed - whole * STEP) < SNAP ? whole * STEP : elapsed;
      sample();
      let steps = 0;
      while (owed >= STEP - 1e-9 && steps < MAX_STEPS) {
        poll();
        Kit.feel.nextStep();
        update(STEP);
        owed -= STEP;
        steps += 1;
      }
      if (owed >= STEP) owed = 0;   // The game is behind: drop the time it cannot catch up.
      if (!attract || frame++ % 2 === 0) draw(Math.max(0, owed / STEP));
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /** Return a random number from `low` up to `high`. */
  function random(low, high) {
    return low + Math.random() * (high - low);
  }

  Object.assign(Kit, { WIDTH, HEIGHT, STEP, MAP_WIDTH, MAP_HEIGHT, BUTTON, attract, panel, inputs, screen, text, textWidth, sprite, disc, playerColor, control, controlWidth, controlRow, lobby, drawLobby, effects, run, random });
})();
