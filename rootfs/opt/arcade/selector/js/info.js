// info.js: the text about the game with the focus.

/** Return "1 player" or "1-2 players" for the players field of a game. */
export function playersText(players) {
  if (!players) return '';
  return String(players) === '1' ? '1 player' : `${players} players`;
}

/** Show the facts of `game` in the element `root`. */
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

  const play = document.createElement('p');
  play.className = 'info-play ui-label ui-hint is-big';
  play.innerHTML = '<arcade-panel buttons="0" class="is-pressing"></arcade-panel> Play';

  root.replaceChildren(title, chips, description, author, play);
  // Start the "come in" motion again for the new game.
  root.classList.remove('is-in');
  void root.offsetWidth;
  root.classList.add('is-in');
}
