// notes.js: the layout of the messages of a fight in a player's side panel, as plain logic (no drawing),
// so that the tests run it in Node. game.js draws the lines this file lays out.
//
// A side panel is 60 px wide and has room for 7 lines. Each line keeps 2 px or more from both edges of
// the panel, so no word touches the field's edge line or the screen's edge. When the notes do not all
// fit, the most important ones stay whole and the least important give way: the capture and its tip
// first, then a lost ship, then the news of a rescue, then the rest.
(() => {
  const BB = (globalThis.BugBash = globalThis.BugBash || {});

  const PANEL = Object.freeze({
    width: 60,
    margin: 2,         // px from each edge of the panel, at the least.
    advance: 6,        // px of one character of the kit's font (5 and a space).
    top: 78,           // Under the ships in reserve and their +N.
    bottom: 137,       // The last pixel a line may reach, over HI and SPRINT.
    line: 8,
    gap: 1,            // Between two notes.
  });
  // The widest line: 9 characters (53 px), centered in the 60 px panel, leaves 3 px or more on each side.
  const MAX_WIDTH = PANEL.width - 2 * PANEL.margin - 1;

  // How important each kind of note is: a higher one keeps its place, and a lower one gives way.
  // The cause of a hit (HIT BY and the enemy) is the most important: if the panel cannot hold both, it stays
  // and REVERTED TO CHECKPOINT gives way.
  const PRIORITY = Object.freeze({ cause: 4, capture: 3, lost: 2, news: 1, minor: 0 });

  // The enemies' names and colors, exactly as the ready screen lists them, so a player connects the two.
  const NAMES = Object.freeze({
    bug: Object.freeze({ name: 'SYNTAX BUG', color: '#46d16a' }),
    moth: Object.freeze({ name: 'RACE CONDITION', color: '#ff4f6d' }),
    boss: Object.freeze({ name: 'HALLUCINATION', color: '#a36bff' }),
  });

  // The label by a wreck: the name of the enemy that hit the ship, in the field, above the ships' row.
  const LABEL = Object.freeze({
    seconds: 1.5,      // Long enough to read; the next ship comes 2 s after a hit at the soonest.
    fade: 0.25,        // The last part of its life: it fades out, with no blinking.
    bottom: 157,       // The lowest pixel of the first row: above the ships' sprites, which start at y 162.
    height: 7,
    rowGap: 2,         // Between two rows of labels, when two would meet.
    rows: 3,
    margin: 3,         // px from the field's edges (a reader saw 2 px as touching the edge line).
  });

  // Where a long word may break, so that it still reads as one word.
  const BREAKS = Object.freeze({ CHECKPOINT: ['CHECK-', 'POINT'] });

  const width = (text) => text.length * PANEL.advance - 1;

  /** Break `text` into lines no wider than MAX_WIDTH. A word too wide alone breaks at its hyphen. */
  function lines(text) {
    const out = [];
    for (const word of String(text).split(' ')) {
      const parts = width(word) > MAX_WIDTH ? (BREAKS[word] || chunks(word)) : [word];
      for (const part of parts) {
        const last = out.length ? out[out.length - 1] : null;
        // After a hyphen, the rest of the word starts the next line.
        if (last !== null && !last.endsWith('-') && width(`${last} ${part}`) <= MAX_WIDTH) out[out.length - 1] = `${last} ${part}`;
        else out.push(part);
      }
    }
    return out;
  }

  /** A word with no break of its own: pieces that fit, each but the last with a hyphen. */
  function chunks(word) {
    const size = Math.floor((MAX_WIDTH + 1) / PANEL.advance) - 1;
    const out = [];
    for (let i = 0; i < word.length; i += size) out.push(word.slice(i, i + size) + (i + size < word.length ? '-' : ''));
    return out;
  }

  /**
   * Lay out the notes of one panel. `notes` are { text, priority } in the order they came. Return
   * [{ note, lines, y }] for the notes that fit, top to bottom in the order they came; a note that does
   * not fit whole is left out, the least important (then the oldest) first.
   */
  function layout(notes) {
    const sized = notes.map((note, order) => ({ note, order, lines: lines(note.text) }));
    const tall = (item) => item.note.height || item.lines.length * PANEL.line;   // A note with a sprite is taller.
    const height = (list) => list.reduce((sum, item) => sum + tall(item), 0) + Math.max(0, list.length - 1) * PANEL.gap;
    const room = PANEL.bottom + 1 - PANEL.top;
    const kept = [...sized];
    while (kept.length && height(kept) > room) {
      // Drop the least important; of those, the oldest.
      let drop = 0;
      for (let i = 1; i < kept.length; i++) if ((kept[i].note.priority || 0) < (kept[drop].note.priority || 0)) drop = i;
      kept.splice(drop, 1);
    }
    let y = PANEL.top;
    return kept.map((item) => {
      const placed = { note: item.note, lines: item.lines, y };
      y += tall(item) + PANEL.gap;
      return placed;
    });
  }

  /**
   * Place the label of a hit by an enemy of `kind` on the wreck at field x `x`. `labels` are the labels up
   * now ({ left, right, row }). The label is centered on the wreck but stays inside the field; when it would
   * meet another label it takes the next row up. In a 2-player game `tag` (P1 or P2) goes before the name,
   * so each label says whose ship it was. Return { text, color, tag, tagWidth, left, right, row, y } (y is its top).
   */
  function placeLabel(labels, kind, x, field, tag = '') {
    const { name, color } = NAMES[kind] || NAMES.bug;
    const w = width(tag ? `${tag} ${name}` : name);
    const left = Math.round(Math.min(field.right - LABEL.margin - w, Math.max(field.left + LABEL.margin, x - w / 2)));
    const right = left + w - 1;
    let row = 0;
    while (row < LABEL.rows - 1 && labels.some((other) => other.row === row && other.left <= right + 3 && left <= other.right + 3)) row += 1;
    const y = LABEL.bottom - LABEL.height + 1 - row * (LABEL.height + LABEL.rowGap);
    return { text: name, color, tag, tagWidth: tag ? width(`${tag} `) + 1 : 0, left, right, row, y };
  }

  BB.NOTES = { PANEL, MAX_WIDTH, PRIORITY, NAMES, LABEL, lines, layout, width, placeLabel };
})();
