// kit.js: the base that this game stands on.
//
// It gives the game a low-resolution screen that fills the window with sharp
// pixels, a pixel font, the players' input (gamepads, and a keyboard for a
// test on a computer), synthesized sound, the join lobby, the map of the
// control panel beside a word (Kit.control), small effects, and the frame
// loop. Each sample game has its own copy of this
// file, because a game folder must work alone (docs/game-standard.md).
const Kit = (() => {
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
    0: '.###. #...# #..## #.#.# ##..# #...# .###.',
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
   * (a color), and '.' is clear. `scale` is the size of one sprite pixel and
   * `flip` mirrors the sprite left to right.
   */
  function sprite(ctx, rows, palette, x, y, scale = 1, flip = false) {
    const left = Math.round(x);
    const top = Math.round(y);
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const color = palette[row[c]];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(left + (flip ? row.length - 1 - c : c) * scale, top + r * scale, scale, scale);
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

  /** Return the width in game pixels of a control: the panel map and its word. */
  function controlWidth(options = {}) {
    const { text: word = '', scale = CONTROL_SCALE } = options;
    return MAP_WIDTH * scale + (word ? MAP_GAP * scale + textWidth(word, scale) : 0);
  }

  /**
   * Show a control: the map of the panel with the buttons to press lit, then
   * the action as a word. The cabinet's buttons have no labels, so a game
   * never writes a button name (docs/game-standard.md).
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
    if (panel) panel.draw(ctx, left, top, { buttons, stick, player, scale });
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

  // The keyboard is for a test on a computer: Player 1 and Player 2 only.
  const KEYBOARD = [
    { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', main: 'Space' },
    { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', main: 'KeyF' },
  ];
  const keysDown = new Set();
  addEventListener('keydown', (event) => {
    keysDown.add(event.code);
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  addEventListener('keyup', (event) => keysDown.delete(event.code));

  // One entry for each player: x and y are -1, 0 or 1; main is true while
  // the main button is held; mainPressed is true for the one step in which
  // it went down.
  const inputs = Array.from({ length: MAX_PLAYERS }, () => (
    { x: 0, y: 0, main: false, mainPressed: false }));

  /** Read the gamepads and the keyboard into `inputs`. */
  function poll() {
    const pads = navigator.getGamepads();
    inputs.forEach((input, index) => {
      const pad = pads[index];
      const keys = KEYBOARD[index] || {};
      const button = (name) => Boolean(pad && pad.buttons[BUTTON[name]] && pad.buttons[BUTTON[name]].pressed)
        || keysDown.has(keys[name]);
      const stick = (axis) => (pad && Math.abs(pad.axes[axis]) > STICK_DEADZONE ? Math.sign(pad.axes[axis]) : 0);
      input.x = (button('right') ? 1 : 0) - (button('left') ? 1 : 0) || stick(0);
      input.y = (button('down') ? 1 : 0) - (button('up') ? 1 : 0) || stick(1);
      const main = button('main');
      input.mainPressed = main && !input.main;
      input.main = main;
    });
  }

  // ------------------------------------------------------------- sound

  let audio = null;

  /** Return the audio context, or null in a demo (a demo is silent). */
  function audioContext() {
    if (attract) return null;
    if (!audio) audio = new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }

  /**
   * Play one synthesized tone. `options`: to (slide to this frequency),
   * type (oscillator type), volume (0 to 1), delay (seconds from now).
   */
  function tone(frequency, seconds, options = {}) {
    const context = audioContext();
    if (!context) return;
    const { to = frequency, type = 'square', volume = 0.12, delay = 0 } = options;
    const at = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + seconds);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + seconds);
  }

  /** Play a burst of noise: a hit, a crash, a splat. */
  function noise(seconds, volume = 0.2) {
    const context = audioContext();
    if (!context) return;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain).connect(context.destination);
    source.start();
  }

  /** Play notes one after the other: a short tune for a start or a win. */
  function tune(frequencies, noteSeconds = 0.09) {
    frequencies.forEach((frequency, index) => tone(frequency, noteSeconds * 1.6, { delay: index * noteSeconds }));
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
          tone(520 + index * 90, 0.12);
        });
        if (!this.joined.includes(true)) return false;
        this.seconds -= dt;
        return startNow || this.seconds <= 0;
      },
    };
  }

  /**
   * Draw the lobby on the ready screen at row `y`: one slot for each player
   * in the player's color, with the map that shows the button that joins,
   * and the time until the start. The lobby is 62 pixels high.
   */
  function drawLobby(ctx, state, y) {
    const SLOT_WIDTH = 76;
    const BLINK_MS = 400;
    const mapHeight = MAP_HEIGHT * CONTROL_SCALE;
    const left = WIDTH / 2 - (state.joined.length * SLOT_WIDTH) / 2;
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

  /** Make a set of effects: particles, text that floats up, and screen shake. */
  function effects() {
    const PARTICLE_GRAVITY = 160;
    const POP_SECONDS = 0.8;
    const POP_RISE = 22;        // Game pixels per second.
    const SHAKE_DECAY = 6;      // Larger stops the shake faster.
    let particles = [];
    let pops = [];
    let shake = 0;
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
      /** Show `string` at (x, y); it floats up and goes. */
      pop(string, x, y, color) {
        pops.push({ string, x, y, color, life: POP_SECONDS });
      },
      /** Shake the screen by about `pixels`. */
      shake(pixels) {
        shake = Math.max(shake, pixels);
      },
      /** Remove all effects, for a new round. */
      clear() {
        particles = [];
        pops = [];
        shake = 0;
      },
      update(dt) {
        particles.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += PARTICLE_GRAVITY * dt; p.life -= dt; });
        particles = particles.filter((p) => p.life > 0);
        pops.forEach((p) => { p.y -= POP_RISE * dt; p.life -= dt; });
        pops = pops.filter((p) => p.life > 0);
        shake = Math.max(0, shake - shake * SHAKE_DECAY * dt - dt);
      },
      /** The shake offset of this frame, for ctx.translate. */
      offset() {
        return shake > 0.5 ? [Math.round((Math.random() - 0.5) * 2 * shake), Math.round((Math.random() - 0.5) * 2 * shake)] : [0, 0];
      },
      draw(ctx) {
        particles.forEach((p) => { ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); });
        pops.forEach((p) => text(ctx, p.string, p.x, p.y, { color: p.color, align: 'center', shadow: '#000' }));
      },
    };
  }

  // ------------------------------------------------------------- loop

  /**
   * Run the game: call update(dt) in fixed steps and draw() once a frame.
   * A demo draws every second frame, to leave the processor to the menu.
   */
  function run(update, draw) {
    let last = performance.now();
    let owed = 0;
    let frame = 0;
    (function tick(now) {
      owed += Math.min(0.1, (now - last) / 1000);
      last = now;
      while (owed >= STEP) {
        poll();
        update(STEP);
        owed -= STEP;
      }
      if (!attract || frame++ % 2 === 0) draw();
      requestAnimationFrame(tick);
    })(last);
  }

  /** Return a random number from `low` up to `high`. */
  function random(low, high) {
    return low + Math.random() * (high - low);
  }

  return { WIDTH, HEIGHT, MAP_WIDTH, MAP_HEIGHT, BUTTON, attract, panel, inputs, screen, text, textWidth, sprite, disc, playerColor, control, controlWidth, controlRow, tone, noise, tune, lobby, drawLobby, effects, run, random };
})();
