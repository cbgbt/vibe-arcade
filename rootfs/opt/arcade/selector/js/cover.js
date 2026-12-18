// cover.js: the front of a game's box.
//
// A game with a cover file shows it. A game with no cover gets a made cover
// from its title and its accent color (docs/game-standard.md).

// Accent colors for games that give none; the game's id selects one.
const PALETTE = ['#ff3d9a', '#2de2e6', '#ffd23f', '#ff7a2f', '#9d4edd', '#5dff8f'];
const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Return the accent color of a game: its own, or a stable one from the palette.
 * A game that this kiosk cannot run has no color: it gets the dim text color.
 */
export function accentOf(game) {
  if (game.blocked) return 'var(--c-dim)';
  if (HEX.test(game.accent || '')) return game.accent;
  let sum = 0;
  for (const letter of game.id) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return PALETTE[sum % PALETTE.length];
}

/** Return a new element that shows the cover of `game` and fills its parent. */
export function coverElement(game) {
  if (game.cover) {
    const picture = document.createElement('img');
    picture.className = 'cover';
    picture.src = game.cover;
    picture.alt = '';
    picture.decoding = 'async';
    picture.draggable = false;
    return picture;
  }
  const made = document.createElement('div');
  made.className = 'cover cover-made';
  const words = game.title.toUpperCase().split(/[\s_-]+/).filter(Boolean).slice(0, 4);
  const longest = Math.max(4, ...words.map((word) => word.length));
  const name = document.createElement('div');
  name.className = 'cover-made-name';
  // The display font is as wide as it is high: the longest word sets the size.
  name.style.fontSize = `${Math.min(15, 80 / longest)}cqw`;
  for (const word of words) {
    const line = document.createElement('span');
    line.textContent = word;
    name.append(line);
  }
  const sun = document.createElement('i');
  sun.className = 'cover-made-sun';
  const floor = document.createElement('i');
  floor.className = 'cover-made-floor';
  made.append(sun, floor, name);
  return made;
}
