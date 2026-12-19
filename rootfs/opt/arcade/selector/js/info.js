// info.js: the text about the game with the focus.

/** Return "1 player" or "1-2 players" for the players field of a game. */
export function playersText(players) {
  if (!players) return '';
  return String(players) === '1' ? '1 player' : `${players} players`;
}

/**
 * Return the notice for a blocked game: this kiosk is too old to run it.
 * The first line makes sense alone; the second tells what to ask for.
 */
function blockedNotice(game) {
  const notice = document.createElement('p');
  notice.className = 'info-blocked ui-notice';
  const what = document.createElement('strong');
  what.textContent = 'Needs a newer arcade';
  const how = document.createElement('span');
  const version = Number.isInteger(game.requires) ? `: version ${game.requires} or newer` : '';
  how.textContent = `Ask the owner to flash the card again${version}.`;
  notice.append(what, how);
  return notice;
}

/** Return the Play prompt: the panel map with the main button lit. */
function playPrompt() {
  const play = document.createElement('p');
  play.className = 'info-play ui-label ui-hint is-big';
  play.innerHTML = '<arcade-panel keys buttons="0" class="is-pressing"></arcade-panel> Play';
  return play;
}

/**
 * Show the facts of `game` in the element `root`. The last line is the Play
 * prompt, or for a blocked game the notice that tells why it does not start.
 */
export function drawInfo(root, game) {
  const title = document.createElement('h2');
  title.className = 'ui-title info-title';
  title.textContent = game.title;
  // A long name gets smaller letters, so that it stays on two lines.
  title.dataset.size = game.title.length <= 10 ? 'big' : game.title.length <= 16 ? 'mid' : 'small';

  const chips = document.createElement('p');
  chips.className = 'info-chips';
  [playersText(game.players), game.genre, game.year].filter(Boolean).forEach((text, index) => {
    const chip = document.createElement('span');
    chip.className = index === 0 && game.players ? 'ui-chip is-lit' : 'ui-chip';
    chip.textContent = text;
    chips.append(chip);
  });

  const description = document.createElement('p');
  description.className = 'info-description';
  description.textContent = game.description;

  const author = document.createElement('p');
  author.className = 'info-author';
  author.textContent = game.author ? `By ${game.author}` : '';

  root.replaceChildren(title, chips, description, author, game.blocked ? blockedNotice(game) : playPrompt());
  // Start the "come in" motion again for the new game.
  root.classList.remove('is-in');
  void root.offsetWidth;
  root.classList.add('is-in');
}

/** The notice of a blocked game in `root` says "no": it moves one time. */
export function refuseInfo(root) {
  const notice = root.querySelector('.ui-notice');
  if (!notice) return;
  notice.classList.remove('is-no');
  void notice.offsetWidth;
  notice.classList.add('is-no');
}
