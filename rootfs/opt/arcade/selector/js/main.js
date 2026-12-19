// main.js: the game menu of the kiosk.
//
// The menu is in one of these modes:
//   wake    the title screen; any button opens the menu
//   menu    the shelf of games; the main button starts the game with the focus
//   moving  a game opens or closes; input waits
//   game    a game runs in a full-screen frame above the menu
//   admin   the kiosk settings panel is open
// The menu reads the gamepads in each mode, and closes a game when a player
// holds the meta pair: the two buttons above the stick.

import { fetchGamesText, fetchStatus } from './api.js';
import { startInput } from './input.js';
import { createShelf } from './shelf.js';
import { createScreen } from './screen.js';
import { createAdmin } from './admin.js';
import { drawInfo, refuseInfo } from './info.js';
import { accentOf } from './cover.js';
import { showBanner, hideBanner } from './banners.js';
import { play } from '/ui/sound.js';

const POLL_MS = 3000;        // How often the menu reads the game list and the status.
const JUMP = 5;              // How many games the right column of buttons moves the focus.
const HOLD_MS = 2000;        // How long the meta pair is held to close a game or the settings.
const SETTINGS_HOLD_MS = 3000;   // How long the pair and stick down are held to open the settings.

// What a hold of the meta pair does in each mode.
const CHORDS = {
  exit: { id: 'exit', label: 'Keep holding: menu', ms: HOLD_MS, stick: '' },
  settings: { id: 'settings', label: 'Keep holding to open the kiosk settings', ms: SETTINGS_HOLD_MS, stick: 'down' },
  close: { id: 'close', label: 'Keep holding to close', ms: HOLD_MS, stick: '' },
};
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
let syncStamp = null;     // The time of the last game update the menu knows of.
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
  $('hint-play').classList.toggle('is-off', Boolean(game.blocked));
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

/** A blocked game does not start: the error sound, and its box and its notice say "no". */
function refuse() {
  play('error');
  shelf.refuse();
  refuseInfo($('info'));
}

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

/** Read the kiosk status: connected gamepads, addresses, the last game update (USB drive or network). */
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
    number.style.color = navigator.arcade.panel.colorOf(p.player);
    chip.append(number, ` ${p.name}`);
    return chip;
  }) : ['No gamepad connected']));
  const sync = status.sync;
  if (sync && syncStamp !== null && sync.time !== syncStamp) {
    showBanner('toast', 8000, sync.message);
    play('ok');
    loadGames();
  }
  syncStamp = sync ? sync.time : 0;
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
    else if (name === 'a' && games[shelf.focus]) {
      if (games[shelf.focus].blocked) refuse();
      else launch(games[shelf.focus]);
    }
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
  chordFor(stickDown) {
    if (mode === 'game') return CHORDS.exit;
    if (mode === 'menu') return stickDown ? CHORDS.settings : null;
    if (mode === 'admin' && !admin.assigning) return CHORDS.close;
    return null;
  },
  chordProgress(part, chord) {
    lastInput = performance.now();
    $('hold-label').textContent = chord.label;
    $('hold-map').setAttribute('stick', chord.stick);
    // In a game the hold banner is the small one in the corner, clear of the game's own text.
    $('hold').classList.toggle('is-small', mode === 'game');
    $('hold').hidden = part < 0.15;
    $('hint').hidden = true;
    $('hold-bar').style.transform = `scaleX(${part})`;
  },
  chordEnd() { $('hold').hidden = true; },
  chord(chord) {
    if (chord === CHORDS.exit && mode === 'game') closeGame();
    else if (chord === CHORDS.settings && mode === 'menu') openAdmin();
    else if (chord === CHORDS.close && mode === 'admin') { play('back'); admin.close(); }
  },
  escape() {
    if (mode === 'game') closeGame();
    else if (mode === 'admin') { play('back'); admin.close(); }
    else if (mode === 'wake') wake();
  },
  settingsKey() { if (mode === 'menu') openAdmin(); },
});

addEventListener('message', (event) => {
  if (event.origin === location.origin && event.data === 'arcade-exit' && mode === 'game') {
    ArcadeKeys.useKeyboard(ArcadeKeys.player || 1);
    closeGame();
  }
});

loadGames();
loadStatus();
setInterval(() => {
  if (mode === 'game' || mode === 'moving') return;
  loadGames();
  loadStatus();
  if (mode === 'menu' && performance.now() - lastInput > IDLE_MS) sleep();
}, POLL_MS);
