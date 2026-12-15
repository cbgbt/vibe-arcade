// selector.js: the game menu of the kiosk.
//
// The page reads /games.json, draws one tile for each game, and takes all its
// input from gamepads (a keyboard works too, for an admin). A game runs in a
// full-screen iframe on top of the menu; the menu continues to read the pads
// and closes the game when a player holds Start + Select.

const HOLD_MS = 2000;          // How long the exit chord is held.
const REPEAT_FIRST_MS = 380;   // Delay before a held direction repeats.
const REPEAT_NEXT_MS = 140;    // Delay between repeats.
const POLL_MS = 3000;          // How often the menu reads the game list and status.
const BUTTON = { a: 0, b: 1, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };

const $ = (id) => document.getElementById(id);
const state = {
  mode: 'wake',        // wake | menu | game | admin | assign
  games: [],
  gamesText: '',
  focus: 0,
  adminFocus: 0,
  status: null,
  usbStamp: null,
  assignOrder: [],
  chordSince: 0,
  chordUsed: false,
};

// ---------------------------------------------------------------- game list

/** Read the game list and draw the grid again when it changed. */
async function loadGames() {
  let text;
  try {
    text = await (await fetch('/games.json')).text();
  } catch { return; }
  if (text === state.gamesText) return;
  const focusedId = state.games[state.focus]?.id;
  state.gamesText = text;
  state.games = JSON.parse(text);
  state.focus = Math.max(0, state.games.findIndex((g) => g.id === focusedId));
  drawGrid();
}

function drawGrid() {
  const grid = $('grid');
  grid.replaceChildren(...state.games.map((game) => {
    const tile = document.createElement('article');
    tile.className = 'tile';
    const art = document.createElement('div');
    art.className = 'art';
    if (game.thumb) art.style.backgroundImage = `url("${game.thumb}")`;
    else art.textContent = game.title.slice(0, 1).toUpperCase();
    const label = document.createElement('div');
    label.className = 'label';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = game.title;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = [playersText(game.players), game.description].filter(Boolean).join(' · ');
    label.append(title, meta);
    tile.append(art, label);
    return tile;
  }));
  $('empty').hidden = state.games.length > 0;
  drawFocus();
}

function playersText(players) {
  if (!players) return '';
  return String(players) === '1' ? '1 player' : `${players} players`;
}

function drawFocus() {
  [...$('grid').children].forEach((tile, i) => tile.classList.toggle('focus', i === state.focus));
  $('grid').children[state.focus]?.scrollIntoView({ block: 'nearest' });
}

/** Move the focus in the grid; the focus stops at the edges. */
function moveFocus(dx, dy) {
  const count = state.games.length;
  if (!count) return;
  const columns = getComputedStyle($('grid')).gridTemplateColumns.split(' ').length;
  const column = state.focus % columns;
  let next = state.focus;
  if (dx && column + dx >= 0 && column + dx < columns) next += dx;
  if (dy) next += dy * columns;
  if (dy > 0 && next >= count && Math.floor(state.focus / columns) < Math.floor((count - 1) / columns)) next = count - 1;
  if (next >= 0 && next < count) state.focus = next;
  drawFocus();
}

// ---------------------------------------------------------------- games

function launch(game) {
  const frame = document.createElement('iframe');
  frame.src = game.path;
  frame.allow = 'gamepad; autoplay; fullscreen';
  $('stage').replaceChildren(frame);
  $('stage').hidden = false;
  frame.addEventListener('load', () => frame.contentWindow.focus());
  state.mode = 'game';
  showBanner('hint', 5000);
}

function closeGame() {
  $('stage').replaceChildren();
  $('stage').hidden = true;
  $('hint').hidden = true;
  state.mode = 'menu';
  loadGames();
}

const bannerTimers = {};
function showBanner(id, ms, text) {
  if (text) $(id).textContent = text;
  $(id).hidden = false;
  clearTimeout(bannerTimers[id]);
  bannerTimers[id] = setTimeout(() => { $(id).hidden = true; }, ms);
}

// ---------------------------------------------------------------- status

/** Read the kiosk status: connected pads, addresses, the last USB update. */
async function loadStatus() {
  try {
    state.status = await (await fetch('/api/status')).json();
  } catch { return; }
  const players = (state.status.pads?.players || []).filter(Boolean);
  $('pads').innerHTML = players.length
    ? players.map((p) => `<b>P${p.player}</b> ${escapeHtml(p.name)}`).join(' &nbsp;·&nbsp; ')
    : 'No gamepad connected';
  const sync = state.status.usbSync;
  if (sync && state.usbStamp !== null && sync.time !== state.usbStamp) {
    showBanner('toast', 8000, sync.message);
    loadGames();
  }
  state.usbStamp = sync ? sync.time : 0;
  if (state.mode === 'admin') drawAdmin();
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// ---------------------------------------------------------------- admin

const ACTIONS = [
  { label: 'Set player order', run: startAssign },
  { label: 'Restart the menu', run: () => location.reload() },
  { label: 'Restart the Pi', danger: true, run: () => power('reboot', 'The Pi restarts now.') },
  { label: 'Shut down the Pi', danger: true, run: () => power('poweroff', 'The Pi shuts down now. Wait for the green light to stop before you remove power.') },
  { label: 'Close', run: closeAdmin },
];

function openAdmin() {
  state.mode = 'admin';
  state.adminFocus = ACTIONS.length - 1;
  $('admin').hidden = false;
  $('admin-note').textContent = '';
  drawAdmin();
  loadStatus();
}

function closeAdmin() {
  $('admin').hidden = true;
  state.mode = 'menu';
}

function drawAdmin() {
  const s = state.status || {};
  const pads = (s.pads?.players || []).filter(Boolean);
  const facts = [
    ['Name', s.hostname ? `${s.hostname}.local` : '…'],
    ['Address', (s.addresses || []).join(', ') || 'No network'],
    ['Image', s.release || '…'],
    ...pads.map((p) => [`Player ${p.player}`, `${p.name} on ${p.port}${p.configured ? '' : ' (not saved)'}`]),
  ];
  if (!pads.length) facts.push(['Gamepads', s.pads?.managed ? 'None connected' : 'Player order is not managed on this machine']);
  $('facts').innerHTML = facts.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('');
  $('actions').replaceChildren(...ACTIONS.map((action, i) => {
    const item = document.createElement('li');
    item.textContent = action.label;
    item.className = [action.danger ? 'danger' : '', i === state.adminFocus ? 'focus' : ''].join(' ').trim();
    return item;
  }));
}

async function post(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Arcade': '1' },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || response.statusText);
  return result;
}

async function power(action, message) {
  try {
    await post('/api/power', { action });
    $('admin-note').textContent = message;
  } catch (error) {
    $('admin-note').textContent = `That did not work: ${error.message}`;
  }
}

/** Start the player order steps: each player presses A in turn. */
function startAssign() {
  const count = (state.status?.pads?.players || []).filter(Boolean).length;
  if (!state.status?.pads?.managed || count === 0) {
    $('admin-note').textContent = 'Connect the gamepads first, then set the player order.';
    return;
  }
  state.mode = 'assign';
  state.assignOrder = [];
  state.assignCount = count;
  $('admin-note').innerHTML = assignPrompt();
}

function assignPrompt() {
  return `Player ${state.assignOrder.length + 1}: press <kbd class="round">A</kbd> on your gamepad. <kbd class="round">B</kbd> stops.`;
}

/** One pad pressed A during the player order steps. `current` is its player number now. */
async function assignPick(current) {
  if (state.assignOrder.includes(current)) return;
  state.assignOrder.push(current);
  if (state.assignOrder.length < state.assignCount) {
    $('admin-note').innerHTML = assignPrompt();
    return;
  }
  state.mode = 'admin';
  try {
    await post('/api/players', { order: state.assignOrder });
    $('admin-note').textContent = 'Player order saved. Each USB port keeps its player number.';
  } catch (error) {
    $('admin-note').textContent = `That did not work: ${error.message}`;
  }
  setTimeout(loadStatus, 1500);
}

// ---------------------------------------------------------------- input

/** A button or direction went down (or repeated). `pad` is the pad's player index. */
function press(name, pad) {
  if (state.mode === 'wake') {
    $('wake').hidden = true;
    state.mode = 'menu';
  } else if (state.mode === 'menu') {
    if (name === 'left') moveFocus(-1, 0);
    else if (name === 'right') moveFocus(1, 0);
    else if (name === 'up') moveFocus(0, -1);
    else if (name === 'down') moveFocus(0, 1);
    else if (name === 'a' && state.games[state.focus]) launch(state.games[state.focus]);
  } else if (state.mode === 'admin') {
    const columns = 2;
    let next = state.adminFocus;
    if (name === 'left') next -= 1;
    else if (name === 'right') next += 1;
    else if (name === 'up') next -= columns;
    else if (name === 'down') next += columns;
    else if (name === 'a') return ACTIONS[state.adminFocus].run();
    else if (name === 'b') return closeAdmin();
    if (next >= 0 && next < ACTIONS.length) state.adminFocus = next;
    drawAdmin();
  } else if (state.mode === 'assign') {
    if (name === 'a') assignPick(pad + 1);
    else if (name === 'b') { state.mode = 'admin'; $('admin-note').textContent = 'Player order not changed.'; }
  }
}

/** The exit chord was held for the full time. */
function chord() {
  if (state.mode === 'game') closeGame();
  else if (state.mode === 'menu') openAdmin();
  else if (state.mode === 'admin') closeAdmin();
}

const held = new Map();   // "pad:name" -> time of the next repeat

function readPads(now) {
  let chordHeld = false;
  for (const pad of navigator.getGamepads()) {
    if (!pad) continue;
    const down = {
      a: pad.buttons[BUTTON.a]?.pressed,
      b: pad.buttons[BUTTON.b]?.pressed,
      up: pad.buttons[BUTTON.up]?.pressed || pad.axes[1] < -0.5,
      down: pad.buttons[BUTTON.down]?.pressed || pad.axes[1] > 0.5,
      left: pad.buttons[BUTTON.left]?.pressed || pad.axes[0] < -0.5,
      right: pad.buttons[BUTTON.right]?.pressed || pad.axes[0] > 0.5,
    };
    if (state.mode === 'wake' && pad.buttons.some((b) => b.pressed)) down.a = true;
    if (pad.buttons[BUTTON.select]?.pressed && pad.buttons[BUTTON.start]?.pressed) chordHeld = true;
    for (const [name, isDown] of Object.entries(down)) {
      const key = `${pad.index}:${name}`;
      if (!isDown) { held.delete(key); continue; }
      const direction = name.length > 1;
      if (!held.has(key)) {
        held.set(key, now + REPEAT_FIRST_MS);
        if (state.mode !== 'game') press(name, pad.index);
      } else if (direction && now >= held.get(key)) {
        held.set(key, now + REPEAT_NEXT_MS);
        if (state.mode !== 'game') press(name, pad.index);
      }
    }
  }

  if (!chordHeld) {
    state.chordSince = 0;
    state.chordUsed = false;
    $('hold').hidden = true;
  } else if (!state.chordUsed && state.mode !== 'wake' && state.mode !== 'assign') {
    if (!state.chordSince) state.chordSince = now;
    const part = Math.min(1, (now - state.chordSince) / HOLD_MS);
    $('hold-label').textContent = state.mode === 'game' ? 'Keep holding to go back to the menu'
      : state.mode === 'menu' ? 'Keep holding to open the kiosk settings' : 'Keep holding to close';
    $('hold').hidden = part < 0.15;
    $('hint').hidden = true;
    $('hold-bar').style.width = `${part * 100}%`;
    if (part >= 1) {
      state.chordUsed = true;
      $('hold').hidden = true;
      chord();
    }
  }
  requestAnimationFrame(readPads);
}

// A keyboard does the same things, for an admin: arrows, Enter, Escape, F1.
const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'a', ' ': 'a', Backspace: 'b' };
addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (state.mode === 'game') closeGame();
    else if (state.mode === 'admin') closeAdmin();
    else if (state.mode === 'wake') press('a', 0);
  } else if (event.key === 'F1' && state.mode === 'menu') {
    openAdmin();
  } else if (KEYS[event.key]) {
    press(KEYS[event.key], 0);
  } else {
    return;
  }
  event.preventDefault();
});
addEventListener('message', (event) => {
  if (event.origin === location.origin && event.data === 'arcade-exit' && state.mode === 'game') closeGame();
});

loadGames();
loadStatus();
setInterval(() => {
  if (state.mode !== 'game') { loadGames(); loadStatus(); }
}, POLL_MS);
requestAnimationFrame(readPads);
