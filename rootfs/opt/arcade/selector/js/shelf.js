// shelf.js: the row of 3D game boxes.
//
// Each game is a box with a front (the cover), two sides and a top. The box
// with the focus is in the middle, near the player and face on; the others
// stand at an angle to the left and right, farther away. When the focus
// moves, the row moves on a spring, so it has weight and goes a little too
// far before it stops.

import { accentOf, coverElement } from './cover.js';

const STIFFNESS = 150;    // How hard the spring pulls the row to the focus.
const DAMPING = 17;       // How fast the row loses speed. Lower: more overshoot.
const EDGE_KICK = 5;      // The speed the row gets when the focus hits an end.
const WINDOW = 7;         // Boxes farther than this from the focus are not drawn.

// Where a box is, in rem and degrees, for its distance from the focus.
const FOCUS_Z = 6;        // The focused box comes this far forward.
const SIDE_Z = -7;        // The first box at each side is this far back.
const SIDE_STEP_Z = -1.3; // Each next box is this much farther back.
const FIRST_GAP = 12.5;   // From the focused box to the first box at its side.
const NEXT_GAP = 8.8;     // Between boxes at the side.
const SIDE_ANGLE = 40;    // How far the side boxes turn to the middle.

/** Make the shelf in the element `track`. */
export function createShelf(track) {
  let boxes = [];        // One element for each game, in order.
  let focus = 0;         // The index of the box with the focus.
  let position = 0;      // Where the row is now; it follows `focus`.
  let speed = 0;
  let last = 0;
  let running = false;

  /** Put each box where it is for the current position of the row. */
  function place() {
    boxes.forEach((box, index) => {
      const offset = index - position;
      const distance = Math.abs(offset);
      if (distance > WINDOW) {
        if (!box.hidden) box.hidden = true;
        return;
      }
      if (box.hidden) box.hidden = false;
      const side = Math.max(-1, Math.min(1, offset));   // -1 left, 0 focus, 1 right
      const near = 1 - Math.abs(side);
      const x = side * FIRST_GAP + (offset - side) * NEXT_GAP;
      const z = near * FOCUS_Z + (1 - near) * (SIDE_Z + Math.max(0, distance - 1) * SIDE_STEP_Z);
      box.style.transform = `translate3d(${x}rem, 0, ${z}rem) rotateY(${-side * SIDE_ANGLE}deg)`;
      // Boxes get darker with distance; the far ones go into the dark.
      box.style.setProperty('--shade', Math.min(0.92, (1 - near) * 0.3 + Math.max(0, distance - 1) * 0.11
        + Math.max(0, distance - (WINDOW - 2)) * 0.25).toFixed(3));
    });
  }

  function step(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    speed += ((focus - position) * STIFFNESS - speed * DAMPING) * dt;
    position += speed * dt;
    if (Math.abs(focus - position) < 0.0005 && Math.abs(speed) < 0.005) {
      position = focus;
      speed = 0;
      running = false;
    }
    place();
    if (running) requestAnimationFrame(step);
  }

  function run() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(step);
  }

  function markFocus() {
    boxes.forEach((box, index) => box.classList.toggle('is-focus', index === focus));
  }

  return {
    /** Show these games; `index` is the game that has the focus. */
    setGames(games, index) {
      boxes = games.map((game) => makeBox(game));
      track.replaceChildren(...boxes);
      focus = Math.max(0, Math.min(games.length - 1, index));
      position = focus;
      speed = 0;
      markFocus();
      place();
    },
    /** Move the focus by `count` boxes. Return false when the focus is at an end and cannot move. */
    move(count) {
      const next = Math.max(0, Math.min(boxes.length - 1, focus + count));
      if (next === focus) {
        speed += Math.sign(count) * EDGE_KICK;
        run();
        return false;
      }
      focus = next;
      markFocus();
      run();
      return true;
    },
    /** The box with the focus says "no": it shakes one time. For a game that cannot start. */
    refuse() {
      const body = boxes[focus]?.querySelector('.box-body');
      if (!body) return;
      body.classList.remove('is-refusing');
      void body.offsetWidth;
      body.classList.add('is-refusing');
      body.addEventListener('animationend', () => body.classList.remove('is-refusing'), { once: true });
    },
    /** The index of the game with the focus. */
    get focus() { return focus; },
  };
}

/**
 * Make the box of one game: a front with the cover, two sides, a top, and a light.
 * The box of a blocked game (one that needs a newer kiosk) is gray.
 */
function makeBox(game) {
  const box = document.createElement('article');
  box.className = game.blocked ? 'box is-blocked' : 'box';
  box.style.setProperty('--accent', accentOf(game));
  const body = document.createElement('div');
  body.className = 'box-body';
  const front = document.createElement('div');
  front.className = 'box-face box-front';
  front.append(coverElement(game));
  body.append(front);
  for (const name of ['left', 'right']) {
    const side = document.createElement('div');
    side.className = `box-face box-side box-${name}`;
    const label = document.createElement('span');
    label.textContent = game.title;
    side.append(label);
    body.append(side);
  }
  const top = document.createElement('div');
  top.className = 'box-face box-top';
  const light = document.createElement('i');
  light.className = 'box-light';
  body.append(top);
  box.append(light, body);
  return box;
}
