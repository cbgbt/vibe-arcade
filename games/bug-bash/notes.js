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
  const PRIORITY = Object.freeze({ capture: 3, lost: 2, news: 1, minor: 0 });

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
    const height = (list) => list.reduce((sum, item) => sum + item.lines.length * PANEL.line, 0) + Math.max(0, list.length - 1) * PANEL.gap;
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
      y += item.lines.length * PANEL.line + PANEL.gap;
      return placed;
    });
  }

  BB.NOTES = { PANEL, MAX_WIDTH, PRIORITY, lines, layout, width };
})();
