// admin.js: the kiosk settings panel.
//
// The panel shows facts about the kiosk and a list of actions. "Set player
// order" asks each player to press the main button in turn and sends the new order to the
// server, which binds each USB port to a player number.

import { post } from './api.js';
import { play } from '/ui/sound.js';

const COLUMNS = 2;
const $ = (id) => document.getElementById(id);

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/**
 * Make the panel. `kiosk` has status() (the last status from the server),
 * refresh() (read the status again) and closed() (the panel closed).
 */
export function createAdmin(kiosk) {
  const actions = [
    { label: 'Set player order', run: startAssign },
    { label: 'Restart the menu', run: () => location.reload() },
    { label: 'Restart the Pi', danger: true, run: () => power('reboot', 'The Pi restarts now.') },
    { label: 'Shut down the Pi', danger: true, run: () => power('poweroff', 'The Pi shuts down now. Wait for the green light to stop before you remove power.') },
    { label: 'Close', run: close },
  ];
  let focus = 0;
  let assigning = false;
  let order = [];       // Current player numbers, in the order the players pressed the main button.
  let padCount = 0;

  function note(text, html = false) {
    if (html) $('admin-note').innerHTML = text;
    else $('admin-note').textContent = text;
  }

  function draw() {
    const s = kiosk.status() || {};
    const pads = (s.pads?.players || []).filter(Boolean);
    const facts = [
      ['Name', s.hostname ? `${s.hostname}.local` : '…'],
      ['Address', (s.addresses || []).join(', ') || 'No network'],
      ['Image', s.release || '…'],
      ['Version', s.kiosk ?? '…'],
      ...pads.map((p) => [`Player ${p.player}`, `${p.name}, ${p.model} on ${p.port}${p.configured ? '' : ' (not saved)'}`]),
    ];
    if (!pads.length) facts.push(['Gamepads', s.pads?.managed ? 'None connected' : 'Player order is not managed on this machine']);
    $('facts').innerHTML = facts.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('');
    $('actions').replaceChildren(...actions.map((action, i) => {
      const item = document.createElement('li');
      item.textContent = action.label;
      item.className = ['ui-button', action.danger ? 'is-danger' : '', i === focus ? 'is-focus' : ''].join(' ').trim();
      return item;
    }));
  }

  function open() {
    focus = actions.length - 1;
    assigning = false;
    $('admin').hidden = false;
    note('');
    draw();
    kiosk.refresh();
  }

  function close() {
    $('admin').hidden = true;
    assigning = false;
    kiosk.closed();
  }

  async function power(action, message) {
    try {
      await post('/api/power', { action });
      note(message);
    } catch (error) {
      play('error');
      note(`That did not work: ${error.message}`);
    }
  }

  /** Start the player order steps: each player presses the main button in turn. */
  function startAssign() {
    const s = kiosk.status();
    const count = (s?.pads?.players || []).filter(Boolean).length;
    if (!s?.pads?.managed || count === 0) {
      play('error');
      note('Connect the gamepads first, then set the player order.');
      return;
    }
    assigning = true;
    order = [];
    padCount = count;
    note(assignPrompt(), true);
  }

  function assignPrompt() {
    const player = order.length + 1;
    return `<span>Player ${player}: press</span><arcade-panel buttons="0" player="${player}" class="is-pressing"></arcade-panel>`
      + '<span>on your panel.</span><arcade-panel buttons="1"></arcade-panel><span>stops.</span>';
  }

  /** One gamepad pressed the main button during the player order steps. `current` is its player number now. */
  async function assignPick(current) {
    if (order.includes(current)) return;
    order.push(current);
    play('ok');
    if (order.length < padCount) {
      note(assignPrompt(), true);
      return;
    }
    assigning = false;
    try {
      await post('/api/players', { order });
      note('Player order saved. Each USB port keeps its player number.');
    } catch (error) {
      play('error');
      note(`That did not work: ${error.message}`);
    }
    setTimeout(kiosk.refresh, 1500);
  }

  /** Do one command from a gamepad or the keyboard. `player` is the gamepad's player index. */
  function press(name, player) {
    if (assigning) {
      if (name === 'a' && player !== undefined) assignPick(player + 1);
      else if (name === 'b') { assigning = false; play('back'); note('Player order not changed.'); }
      return;
    }
    if (name === 'a') { play('select'); return actions[focus].run(); }
    if (name === 'b') { play('back'); return close(); }
    const step = { left: -1, right: 1, up: -COLUMNS, down: COLUMNS }[name];
    if (!step) return;
    const next = focus + step;
    if (next >= 0 && next < actions.length) { focus = next; play('move'); } else play('edge');
    draw();
  }

  return {
    open, close, draw, press,
    /** True while the player order steps run; the exit chord does nothing then. */
    get assigning() { return assigning; },
  };
}
