// panel.js: the map of one player's control panel.
//
// The buttons of the cabinet have no labels, so a screen cannot say "press A".
// A screen shows a small map of the panel with the button to press lit. This
// file is the one place that knows the shape of the panel. It gives every page
// navigator.arcade.panel, with three ways to show the map:
//
//   panel.svg({ buttons: [0] })                 SVG markup, for a page made of elements
//   panel.draw(ctx, x, y, { buttons: [0] })     pixels on a 2D canvas, for a pixel game
//   <arcade-panel buttons="0"></arcade-panel>   an element that does the first for you
//
// A page names a button by the index it reads in navigator.getGamepads(), so
// the map always shows the physical button that the page will see.
//
// The server adds this script to every game page before shim.js, and the menu
// loads it too. docs/design-system.md has the rules for when and how to show
// the map.
(() => {
  if (navigator.arcade?.panel) return;

  // The map is a grid of cells, WIDTH x HEIGHT. A button is 3 x 3 cells.
  const WIDTH = 25;
  const HEIGHT = 14;
  const BUTTON_CELLS = 3;
  // Top-left cell of each button, by its index in the standard gamepad layout.
  //   8 9         2 3 4      the two above the stick; the top row of the six
  //  stick        0 1 5      the stick; the bottom row of the six
  // The middle column of the six is one cell higher, as on the cabinet.
  const BUTTONS = {
    8: [1, 1], 9: [5, 1],
    2: [13, 3], 3: [17, 2], 4: [21, 3],
    0: [13, 9], 1: [17, 8], 5: [21, 9],
  };
  // The stick is a 5 x 5 ring with its top-left cell here.
  const STICK = [2, 7];
  const STICK_CELLS = 5;
  // The cells of the arrow for each direction of the stick, tip first.
  const ARROWS = {
    left: [[0, 9], [1, 8], [1, 9], [1, 10]],
    right: [[8, 9], [7, 8], [7, 9], [7, 10]],
    up: [[4, 5], [3, 6], [4, 6], [5, 6]],
    down: [[4, 13], [3, 12], [4, 12], [5, 12]],
  };
  const STICK_SETS = { lr: ['left', 'right'], ud: ['up', 'down'], all: ['left', 'right', 'up', 'down'] };

  // The lit color of each player is the color of that player's panel on the
  // cabinet. A map that is for all players is lit white.
  const PLAYER_COLORS = ['#4aa8ff', '#ffcf3f', '#ff4fa3', '#4be3a0'];
  const ANY_PLAYER_COLOR = '#ffffff';
  const DIM_COLOR = 'rgb(255 255 255 / 48%)';

  /** Return the lit color for a 1-based player number, or for all players. */
  function colorOf(player) {
    return PLAYER_COLORS[player - 1] || ANY_PLAYER_COLOR;
  }

  /** Return the stick directions that `stick` names: one direction, "lr", "ud", "all", or a list of directions. */
  function directions(stick) {
    if (!stick) return [];
    if (Array.isArray(stick)) return stick.filter((name) => ARROWS[name]);
    return STICK_SETS[stick] || (ARROWS[stick] ? [stick] : []);
  }

  /**
   * Draw the map on a 2D canvas with its top-left corner at (x, y).
   * Options: buttons (indexes to light), stick (directions to show),
   * player (1-based, for the lit color), scale (size of one cell, default 1),
   * dim (color of the parts that are not lit).
   * The map is panel.WIDTH x panel.HEIGHT cells.
   */
  function draw(ctx, x, y, { buttons = [], stick, player, scale = 1, dim = DIM_COLOR } = {}) {
    const lit = colorOf(player);
    const cell = (cx, cy, w = 1, h = 1) => ctx.fillRect(x + cx * scale, y + cy * scale, w * scale, h * scale);
    for (const [index, [cx, cy]] of Object.entries(BUTTONS)) {
      ctx.fillStyle = buttons.includes(Number(index)) ? lit : dim;
      cell(cx, cy, BUTTON_CELLS, BUTTON_CELLS);
    }
    const [sx, sy] = STICK;
    ctx.fillStyle = dim;
    cell(sx, sy, STICK_CELLS, 1);
    cell(sx, sy + STICK_CELLS - 1, STICK_CELLS, 1);
    cell(sx, sy + 1, 1, STICK_CELLS - 2);
    cell(sx + STICK_CELLS - 1, sy + 1, 1, STICK_CELLS - 2);
    const arrows = directions(stick);
    if (arrows.length) {
      ctx.fillStyle = lit;
      cell(sx + 1, sy + 1, STICK_CELLS - 2, STICK_CELLS - 2);
      for (const name of arrows) for (const [cx, cy] of ARROWS[name]) cell(cx, cy);
    }
  }

  /**
   * Return the map as SVG markup. Options: buttons, stick and player as in
   * draw(). The picture is panel.WIDTH : panel.HEIGHT; set its size with CSS.
   */
  function svg({ buttons = [], stick, player } = {}) {
    const lit = colorOf(player);
    const half = BUTTON_CELLS / 2;
    let body = `<rect x="-1" y="-1" width="${WIDTH + 2}" height="${HEIGHT + 2}" rx="2.5" fill="rgb(0 0 0 / 35%)" stroke="${DIM_COLOR}" stroke-width="0.3"/>`;
    for (const [index, [cx, cy]] of Object.entries(BUTTONS)) {
      const on = buttons.includes(Number(index));
      if (on) body += `<circle cx="${cx + half}" cy="${cy + half}" r="2.3" fill="${lit}" opacity="0.3"/>`;
      body += `<circle cx="${cx + half}" cy="${cy + half}" r="1.35" fill="${on ? lit : 'rgb(0 0 0 / 40%)'}" stroke="${on ? lit : DIM_COLOR}" stroke-width="0.45"/>`;
    }
    const centerX = STICK[0] + STICK_CELLS / 2;
    const centerY = STICK[1] + STICK_CELLS / 2;
    const arrows = directions(stick);
    body += `<circle cx="${centerX}" cy="${centerY}" r="2.2" fill="rgb(0 0 0 / 40%)" stroke="${DIM_COLOR}" stroke-width="0.45"/>`;
    body += `<circle cx="${centerX}" cy="${centerY}" r="1.1" fill="${arrows.length ? lit : DIM_COLOR}"/>`;
    const turn = { right: 0, down: 90, left: 180, up: 270 };
    for (const name of arrows) {
      body += `<path d="M5.2 0 L3.1 -1.8 L3.1 1.8 Z" fill="${lit}" transform="translate(${centerX} ${centerY}) rotate(${turn[name]})"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1.5 -1.5 ${WIDTH + 3} ${HEIGHT + 3}" role="img" aria-label="Control panel map">${body}</svg>`;
  }

  /** <arcade-panel buttons="8 9" stick="down" player="1">: the map as an element. */
  class ArcadePanel extends HTMLElement {
    static observedAttributes = ['buttons', 'stick', 'player'];

    connectedCallback() { this.render(); }

    attributeChangedCallback() { this.render(); }

    render() {
      const buttons = (this.getAttribute('buttons') || '').split(/[\s,]+/).filter(Boolean).map(Number);
      const player = Number(this.getAttribute('player')) || undefined;
      const stick = this.getAttribute('stick');
      this.innerHTML = svg({ buttons, stick, player });
      if (!this.hasAttribute('keys') || !globalThis.ArcadeKeys) return;
      for (const number of [1, 2]) {
        const keycap = document.createElement('kbd');
        keycap.dataset.player = number;
        const names = ArcadeKeys.hint(number, buttons, stick);
        if (!names) continue;
        keycap.textContent = names.join(stick === 'all' ? '' : ' / ').replaceAll('Num', 'Num ');
        if (number === 2 && buttons.length === 1 && buttons[0] === 0) keycap.append(' / Enter');
        this.append(keycap);
      }
    }
  }
  customElements.define('arcade-panel', ArcadePanel);
  // The element is as high as two lines of capital letters; a page can change that.
  const style = document.createElement('style');
  style.textContent = ':where(arcade-panel) { display: inline-block; height: 2em; aspect-ratio: '
    + `${WIDTH + 3} / ${HEIGHT + 3}; vertical-align: middle; flex: none; } `
    + ':where(arcade-panel) > svg { display: block; width: 100%; height: 100%; }';
  document.documentElement.appendChild(style);

  navigator.arcade = {
    ...navigator.arcade,
    panel: Object.freeze({ WIDTH, HEIGHT, draw, svg, colorOf }),
  };
})();
