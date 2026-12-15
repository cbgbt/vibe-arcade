// main.js: the game menu of the kiosk.
//
// The menu is in one of these modes:
//   wake    the title screen; any button opens the menu
//   menu    the shelf of games; A starts the game with the focus
//   moving  a game opens or closes; input waits
//   game    a game runs in a full-screen frame above the menu
//   admin   the kiosk settings panel is open
// The menu reads the gamepads in each mode, and closes a game when a player
// holds Start + Select.

import { fetchGamesText, fetchStatus } from './api.js';
import { startInput } from './input.js';
import { createShelf } from './shelf.js';
import { createScreen } from './screen.js';
import { createAdmin } from './admin.js';
import { drawInfo } from './info.js';
import { accentOf } from './cover.js';
import { showBanner, hideBanner } from './banners.js';
import { play } from '/ui/sound.js';

const POLL_MS = 3000;        // How often the menu reads the game list and the status.
const JUMP = 5;              // How many games L and R move the focus.
const IDLE_MS = 180000;      // With no input for this long, the menu shows the title screen again.
const LAUNCH_MS = 450;       // The length of the motion into a game.
const RETURN_MS = 320;       // The length of the motion out of a game.

const $ = (id) => document.getElementById(id);
const shelf = createShelf($('shelf-track'));
const screen = createScreen($('screen'));
const admin = createAdmin({
  status: () => status,
  refresh: loadStatus,
  closed: () => { setMode('menu'); showFocus(); },
});

let mode = 'wake';
let games = [];
let gamesText = '';
let status = null;
let usbStamp = null;
let lastInput = performance.now();

function setMode(next) {
  mode = next;
  document.body.className = `ui-page mode-${next}`;
}

// ---------------------------------------------------------------- game list

/** Read the game list and make the shelf again when the list changed. */
async function loadGames() {
  const text = await fetchGamesText();
  if (text === null || text === gamesText) return;
  const focusedId = games[shelf.focus]?.id;
  gamesText = text;
  games = JSON.parse(text);
  shelf.setGames(games, games.findIndex((game) => game.id === focusedId));
  $('empty').hidden = games.length > 0;
  $('menu').classList.toggle('is-empty', games.length === 0);
  showFocus();
}

/** Show the game with the focus on the screen, in the text, and in the count. */
function showFocus() {
  const game = games[shelf.focus];
  $('count').textContent = game ? `${pad2(shelf.focus + 1)} / ${pad2(games.length)}` : '';
  if (!game) {
    screen.clear();
    $('info').replaceChildren();
    return;
  }
  document.body.style.setProperty('--accent', accentOf(game));
  drawInfo($('info'), game);
  if (mode === 'menu') screen.show(game);
  else screen.clear();
}

const pad2 = (number) => String(number).padStart(2, '0');

function moveFocus(count) {
  if (!games.length) return;
  if (shelf.move(count)) {
    play('move');
    showFocus();
  } else {
    play('edge');
  }
}

// ---------------------------------------------------------------- games

/** Start a game: the menu flies away, then the game comes on as an old TV does. */
function launch(game) {
  setMode('moving');
  screen.clear();
  play('launch');
  document.body.classList.add('is-launching');
  setTimeout(() => {
    const frame = document.createElement('iframe');
    frame.src = game.path;
    frame.allow = 'gamepad; autoplay; fullscreen';
    frame.addEventListener('load', () => frame.contentWindow.focus());
    $('stage').replaceChildren(frame);
    $('stage').hidden = false;
    setMode('game');
    showBanner('hint', 5000);
  }, LAUNCH_MS);
}

/** Close the game: its picture goes to a line and a dot, then the menu comes back. */
function closeGame() {
  setMode('moving');
  hideBanner('hint');
  play('back');
  document.body.classList.add('is-closing');
  setTimeout(() => {
    $('stage').replaceChildren();
    $('stage').hidden = true;
    setMode('menu');
    document.body.classList.add('is-returning');
    lastInput = performance.now();
    showFocus();
    loadGames();
    window.focus();
  }, RETURN_MS);
}

// ---------------------------------------------------------------- status

/** Read the kiosk status: connected gamepads, addresses, the last USB update. */
async function loadStatus() {
  const next = await fetchStatus();
  if (!next) return;
  status = next;
  const players = (status.pads?.players || []).filter(Boolean);
  $('pads').replaceChildren(...(players.length ? players.map((p) => {
    const chip = document.createElement('span');
    chip.className = 'ui-chip';
    const number = document.createElement('b');
    number.textContent = `P${p.player}`;
    chip.append(number, ` ${p.name}`);
    return chip;
  }) : ['No gamepad connected']));
  const sync = status.usbSync;
  if (sync && usbStamp !== null && sync.time !== usbStamp) {
    showBanner('toast', 8000, sync.message);
    play('ok');
    loadGames();
  }
  usbStamp = sync ? sync.time : 0;
  if (mode === 'admin') admin.draw();
}

// ---------------------------------------------------------------- input

function wake() {
  setMode('menu');
  document.body.classList.add('is-returning');
  play('wake');
  showFocus();
}

function sleep() {
  setMode('wake');
  screen.clear();
}

/** A button or direction went down (or repeated). `player` is the gamepad's player index. */
function press(name, player) {
  lastInput = performance.now();
  if (mode === 'wake') {
    wake();
  } else if (mode === 'menu') {
    if (name === 'left') moveFocus(-1);
    else if (name === 'right') moveFocus(1);
    else if (name === 'l') moveFocus(-JUMP);
    else if (name === 'r') moveFocus(JUMP);
    else if (name === 'a' && games[shelf.focus]) launch(games[shelf.focus]);
  } else if (mode === 'admin') {
    admin.press(name, player);
  }
}

function openAdmin() {
  setMode('admin');
  screen.clear();
  play('open');
  admin.open();
}

startInput({
  press,
  anyButton: () => mode === 'wake',
  chordLabel: () => (mode === 'game' ? 'Keep holding to go back to the menu'
    : mode === 'menu' ? 'Keep holding to open the kiosk settings'
      : mode === 'admin' && !admin.assigning ? 'Keep holding to close' : null),
  chordProgress(part, label) {
    lastInput = performance.now();
    $('hold-label').textContent = label;
    $('hold').hidden = part < 0.15;
    $('hint').hidden = true;
    $('hold-bar').style.transform = `scaleX(${part})`;
  },
  chordEnd() { $('hold').hidden = true; },
  chord() {
    if (mode === 'game') closeGame();
    else if (mode === 'menu') openAdmin();
    else if (mode === 'admin') { play('back'); admin.close(); }
  },
  escape() {
    if (mode === 'game') closeGame();
    else if (mode === 'admin') { play('back'); admin.close(); }
    else if (mode === 'wake') wake();
  },
  settingsKey() { if (mode === 'menu') openAdmin(); },
});

addEventListener('message', (event) => {
  if (event.origin === location.origin && event.data === 'arcade-exit' && mode === 'game') closeGame();
});

loadGames();
loadStatus();
setInterval(() => {
  if (mode === 'game' || mode === 'moving') return;
  loadGames();
  loadStatus();
  if (mode === 'menu' && performance.now() - lastInput > IDLE_MS) sleep();
}, POLL_MS);
