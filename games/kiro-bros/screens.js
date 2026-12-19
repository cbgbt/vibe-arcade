// screens.js: draws the title, the character select, the READY/FIGHT banner
// and the result of Kiro Bros. The cabinet's buttons have no labels, so every
// control is the panel map with the button lit and the action as a word
// (docs/game-standard.md). The top-left corner stays empty: the kiosk's hint
// is there for the first 5 seconds.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const W = Kit.WIDTH;
  const CARD_W = 64;
  const CARD_H = 76;
  const CARD_GAP = 8;
  const CARD_TOP = 22;

  const CONTROLS_ROW_1 = [{ stick: 'all', text: 'MOVE' }, { buttons: [0], text: 'ATTACK' }, { buttons: [1], text: 'SPECIAL' }];
  const CONTROLS_ROW_2 = [{ buttons: [2], text: 'JUMP' }, { buttons: [3], text: 'SHIELD' }, { buttons: [4], text: 'SMASH' }];

  /** Draw a row of controls at scale 1, centered, with the top of the maps at `y`. */
  function controlRow(ctx, y, list, gap = 10) {
    const total = list.reduce((sum, c) => sum + Kit.controlWidth({ ...c, scale: 1 }), 0) + gap * (list.length - 1);
    let x = Math.round((W - total) / 2);
    list.forEach((c) => { x += Kit.control(ctx, x, y, { ...c, scale: 1 }) + gap; });
  }

  function sprite(ctx, id, x, y, scale, alt = false, flip = false) {
    const s = KB.SPRITES[id];
    Kit.sprite(ctx, s.rows, alt ? s.alt : s.palette, Math.round(x), Math.round(y), scale, flip);
  }

  /** The title: the logo, the roster in a row, and the control to start. */
  function title(ctx, time) {
    KB.render.background(ctx, time);
    const bob = Math.round(Math.sin(time * 2) * 2);
    Kit.text(ctx, 'KIRO BROS', W / 2, 24 + bob, { color: '#f2ecff', scale: 4, align: 'center', shadow: '#5b2bc4' });
    Kit.text(ctx, 'A PLATFORM FIGHTER FOR TWO', W / 2, 62, { color: '#c9a8ff', align: 'center', shadow: '#000' });
    KB.ROSTER.forEach((c, i) => {
      const x = 52 + i * 62;
      const hop = Math.floor(time * 3 + i) % 4 === 0 ? -2 : 0;
      sprite(ctx, c.id, x, 84 + hop, 2, false, i >= 2);
      Kit.text(ctx, c.name, x + 14, 124, { color: KB.SPRITES[c.id].color, align: 'center', shadow: '#000' });
    });
    if (Math.floor(time * 2) % 2 === 0) controlRow(ctx, 138, [{ buttons: [0], text: 'START' }]);
    controlRow(ctx, 160, [{ stick: 'all', text: 'MOVE' }, { buttons: [0], text: 'ATTACK' }, { buttons: [3], text: 'SHIELD' }]);
  }

  function bars(ctx, x, y, value, color) {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < value ? color : '#2a2440';
      ctx.fillRect(x + i * 5, y, 4, 4);
    }
  }

  /** The character select. `sel` is { cursor: [i, i], locked: [b, b], stage: i }. */
  function select(ctx, sel, time) {
    KB.render.background(ctx, time);
    Kit.text(ctx, 'CHOOSE YOUR KIRO', W / 2, 6, { color: '#f2ecff', scale: 2, align: 'center', shadow: '#5b2bc4' });
    const left = (W - (KB.ROSTER.length * CARD_W + (KB.ROSTER.length - 1) * CARD_GAP)) / 2;
    KB.ROSTER.forEach((c, i) => {
      const x = left + i * (CARD_W + CARD_GAP);
      ctx.fillStyle = 'rgb(6 6 18 / 82%)';
      ctx.fillRect(x, CARD_TOP, CARD_W, CARD_H);
      const hop = sel.cursor.some((cur, p) => cur === i && !sel.locked[p]) && Math.floor(time * 4) % 2 ? -1 : 0;
      sprite(ctx, c.id, x + CARD_W / 2 - 14, CARD_TOP + 4 + hop, 2);
      Kit.text(ctx, c.name, x + CARD_W / 2, CARD_TOP + 43, { color: KB.SPRITES[c.id].color, align: 'center', shadow: '#000' });
      [['WGT', c.bars.weight], ['SPD', c.bars.speed], ['AIR', c.bars.air]].forEach(([label, value], row) => {
        Kit.text(ctx, label, x + 7, CARD_TOP + 53 + row * 7, { color: '#8a7cb8' });
        bars(ctx, x + 31, CARD_TOP + 54 + row * 7, value, KB.SPRITES[c.id].color);
      });
      [0, 1].forEach((p) => {
        if (sel.cursor[p] !== i) return;
        ctx.strokeStyle = Kit.playerColor(p + 1);
        ctx.lineWidth = 2;
        const inset = 1 + p * 2;
        ctx.strokeRect(x + inset, CARD_TOP + inset, CARD_W - 2 * inset, CARD_H - 2 * inset);
        Kit.text(ctx, sel.locked[p] ? 'READY' : `P${p + 1}`, x + (p ? CARD_W - 4 : 4), CARD_TOP + CARD_H + 2, { color: Kit.playerColor(p + 1), align: p ? 'right' : 'left', shadow: '#000' });
      });
    });
    [0, 1].forEach((p) => {
      const c = KB.ROSTER[sel.cursor[p]];
      const x = p === 0 ? 10 : W / 2 + 4;
      ctx.fillStyle = 'rgb(6 6 18 / 82%)';
      ctx.fillRect(x, 106, W / 2 - 14, 27);
      Kit.text(ctx, `P${p + 1} ${c.name}`, x + 3, 108, { color: Kit.playerColor(p + 1) });
      Kit.text(ctx, `SPECIAL: ${c.special}`, x + 3, 116, { color: '#e8e0ff' });
      Kit.text(ctx, `UP SPECIAL: ${c.upSpecial}`, x + 3, 124, { color: '#e8e0ff' });
    });
    Kit.text(ctx, `STAGE: ${KB.STAGES[sel.stage].name}`, W / 2, 136, { color: '#c9a8ff', align: 'center', shadow: '#000' });
    controlRow(ctx, 144, CONTROLS_ROW_1);
    controlRow(ctx, 160, CONTROLS_ROW_2);
    Kit.text(ctx, 'W/UP ALSO JUMP, AGAIN: DOUBLE. DODGE DOWN: WAVEDASH', W / 2, 172, { color: '#8a7cb8', align: 'center' });
  }

  /** A banner over the fight: READY, then FIGHT. */
  function banner(ctx, text, color) {
    Kit.text(ctx, text, W / 2, 60, { color, scale: 4, align: 'center', shadow: '#000' });
  }

  /** The result over the last frame of the fight. */
  function result(ctx, world, stats, time) {
    ctx.fillStyle = 'rgb(8 4 20 / 94%)';
    ctx.fillRect(0, 0, W, Kit.HEIGHT);
    Kit.text(ctx, 'GAME!', W / 2, 14, { color: '#ffcf3f', scale: 4, align: 'center', shadow: '#5b2bc4' });
    const win = world.winner;
    if (win < 0) {
      Kit.text(ctx, 'DRAW', W / 2, 54, { color: '#fff', scale: 2, align: 'center', shadow: '#000' });
    } else {
      const f = world.fighters[win];
      const bob = Math.floor(time * 4) % 2;
      sprite(ctx, f.char.id, W / 2 - 21, 52 - bob, 3, f.alt);
      Kit.text(ctx, `P${win + 1} ${f.char.name} WINS`, W / 2, 112, { color: Kit.playerColor(win + 1), scale: 2, align: 'center', shadow: '#000' });
      Kit.text(ctx, f.char.quote, W / 2, 130, { color: '#e8e0ff', align: 'center', shadow: '#000' });
    }
    world.fighters.forEach((f, i) => {
      Kit.text(ctx, `P${i + 1} KOS ${stats.kos[i]}  DAMAGE TAKEN ${Math.floor(stats.taken[i])}`, W / 2, 140 + i * 8, { color: Kit.playerColor(i + 1), align: 'center', shadow: '#000' });
    });
    controlRow(ctx, 160, [{ buttons: [0], text: 'REMATCH' }, { buttons: [3], text: 'MENU' }]);
  }

  KB.screens = { title, select, banner, result };
})();
