// covers.js: draws the cover of each sample game as pixel art.
//
// Each cover is drawn at 150 x 200 game pixels with the pixel font and the
// sprite functions of kit.js. make-covers.mjs opens covers.html, scales each
// drawing by 4 without smoothing, and saves games/<id>/cover.png (600 x 800,
// the 3:4 shape of docs/game-standard.md). Run it again after a change here.

const COVER_WIDTH = 150;
const COVER_HEIGHT = 200;
const TITLE_SCALE = 3;
const TITLE_LINE = 25;      // From the top of one title line to the top of the next.

const STAR = ['...y...', '..yyy..', 'yywyyyy', '.yyyyy.', '.yyyyy.', 'yyy.yyy', 'yy...yy'];
const RUNNER = ['..hhh..s', '..ssk.c.', '..sss.c.', '.ccccc..', 's.ccc...', '..ccc...', '..d.dd..', '.d......'];

/** Draw horizontal bands of color from the top to the bottom of the cover. */
function bands(ctx, colors) {
  const height = Math.ceil(COVER_HEIGHT / colors.length);
  colors.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, index * height, COVER_WIDTH, height);
  });
}

/** Draw the lines of a title, centered, with a dark edge so that it reads on any art. */
function title(ctx, lines, y, colors, edge = '#000000') {
  lines.forEach((line, row) => {
    const top = y + row * TITLE_LINE;
    const left = Math.round((COVER_WIDTH - Kit.textWidth(line, TITLE_SCALE)) / 2);
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1], [2, 2], [3, 3]]) {
      Kit.text(ctx, line, left + dx, top + dy, { color: edge, scale: TITLE_SCALE });
    }
    [...line].forEach((char, index) => {
      const color = Array.isArray(colors) ? colors[(index + row) % colors.length] : colors;
      Kit.text(ctx, char, left + index * 6 * TITLE_SCALE, top, { color, scale: TITLE_SCALE });
    });
  });
}

/** Draw the small line at the bottom of a cover: the genre and the players. */
function tag(ctx, string, color) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, COVER_HEIGHT - 19, COVER_WIDTH, 19);
  ctx.fillStyle = color;
  ctx.fillRect(0, COVER_HEIGHT - 20, COVER_WIDTH, 1);
  Kit.text(ctx, string, COVER_WIDTH / 2, COVER_HEIGHT - 14, { color, align: 'center' });
}

/** Scatter small stars on the part of the cover above `bottom`. `seed` fixes the places. */
function sky(ctx, bottom, seed, colors) {
  let value = seed;
  for (let i = 0; i < 70; i++) {
    value = (value * 1103515245 + 12345) % 2147483648;
    const x = value % COVER_WIDTH;
    const y = Math.floor(value / COVER_WIDTH) % bottom;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, y, 1, 1);
  }
}

/** Draw a crescent moon: the pixels of one circle that are not in a second circle. */
function crescent(ctx, x, y, radius, cutX, cutY, cutRadius, color) {
  ctx.fillStyle = color;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const inMoon = dx * dx + dy * dy <= (radius + 0.5) ** 2;
      const inCut = (x + dx - cutX) ** 2 + (y + dy - cutY) ** 2 <= (cutRadius + 0.5) ** 2;
      if (inMoon && !inCut) ctx.fillRect(x + dx, y + dy, 1, 1);
    }
  }
}

// Bug Bash: the art of games/bug-bash/sprites.js.
const GHOSTY = ['....OOOOOO....', '..OOWWWWWWOO..', '.OWWWWWWWWWWO.', '.OWWWWWWWWWWO.', 'OWWWEEWWEEWWWO', 'OWWWEEWWEEWWWO', 'OWWWEEWWEEWWWO',
  'OWWWWWWWWWWWWO', 'OWWWWPPPPWWWWO', 'OWWWWWWWWWWWWO', 'OSWWWWWWWWWWSO', 'OSSWWWWWWWWSSO', 'OSSSWWWWWWSSSO', 'OWSSWWWWWWSSWO', 'OWWSWWWWWWSWWO',
  'OWW.OWWWWO.WWO', '.OO..OOOOO.OO.'];
const HOOK = ['....OOOOOO....', '..OOTTTTTTOO..', '.OTTTTTTTTTTO.', 'OTTTTTTTTTTTTO', 'OTVVVVVVVVVVTO', 'OTVEEVVVVEEVTO', 'OTVVVVVVVVVVTO',
  'OTTTTTTTTTTTTO', 'OTTTTTTTTTTHHO', '.OTTTTTTTTHOOH', '.OTTDDDDTTHO.H', '.OTTTTTTTTHOHH', '.OTTTTTTTTTHH.', '.OTTTTTTTTTO..', '..OTTO..OTTO..',
  '.OOTTO..OTTOO.', '.OOOOO..OOOOO.'];
const BUG = ['.a.....a.', '..a...a..', '..bbbbb..', '.bcbbbcb.', 'bbbdbdbbb', 'b.bbbbb.b', '..b...b..', '.b.....b.'];
const MOTH = ['r...a.a...r', 'rr..aaa..rr', 'rrr.bbb.rrr', 'rrrrbcbrrrr', '.rrsbbbsrr.', '..rsbbbsr..', '...r.b.r...', '.....b.....'];
const BOSS = ['..a.......a..', '...a.....a...', '..ppppppppp..', '.ppwwwwwwwpp.', 'ppwwwkkkwwwpp', 'ppwwwkkkwwwpp', '.ppwwwwwwwpp.', 'p.ppppppppp.p',
  'p.p.p...p.p.p', '..p.......p..'];

const COVERS = {
  'moon-volley'(ctx) {
    bands(ctx, ['#07061a']);
    sky(ctx, 150, 21, ['#ffffff', '#6d6a99']);
    Kit.disc(ctx, 118, 92, 22, '#2f6fe0');
    ctx.fillStyle = '#3fbf6a';
    ctx.fillRect(104, 80, 13, 8);
    ctx.fillRect(108, 88, 10, 10);
    ctx.fillRect(122, 96, 12, 8);
    ctx.fillRect(126, 76, 7, 5);
    ctx.fillStyle = '#e8f2ff';
    ctx.fillRect(106, 73, 11, 3);
    ctx.fillRect(118, 109, 12, 3);
    // The path of the ball, then the ball.
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = '#b48cff';
      ctx.fillRect(22 + i * 6, 128 - Math.round(Math.sin((i / 9) * Math.PI * 0.75) * 46), 2, 2);
    }
    Kit.disc(ctx, 80, 84, 13, '#d6d2e6');
    Kit.disc(ctx, 78, 82, 10, '#ffffff');
    ctx.fillStyle = '#8f8aa3';
    ctx.fillRect(0, 164, COVER_WIDTH, 36);
    ctx.fillStyle = '#c9c4d6';
    ctx.fillRect(0, 164, COVER_WIDTH, 2);
    ctx.fillStyle = '#6a657e';
    ctx.fillRect(12, 172, 18, 3);
    ctx.fillRect(110, 174, 24, 3);
    for (let y = 122; y < 164; y += 4) {
      ctx.fillStyle = (y - 122) % 8 === 0 ? '#ffffff' : '#b48cff';
      ctx.fillRect(73, y, 4, 4);
    }
    Kit.disc(ctx, 75, 122, 3, '#ffffff');
    [[30, '#1f5fa6', '#4aa8ff', 1], [120, '#b3861a', '#ffcf3f', -1]].forEach(([x, dark, light, forward]) => {
      const baseY = x === 30 ? 150 : 164;
      ctx.fillStyle = '#6a657e';
      ctx.fillRect(x - 14, 166, 28, 2);
      for (const [radius, color] of [[20, dark], [17, light]]) {
        ctx.fillStyle = color;
        for (let dy = -radius; dy <= 0; dy++) {
          const half = Math.floor(Math.sqrt((radius + 0.5) ** 2 - dy * dy));
          ctx.fillRect(x - half, baseY + dy - 1, half * 2 + 1, 1);
        }
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + forward * 8 - 4, baseY - 15, 8, 8);
      ctx.fillStyle = '#10102a';
      ctx.fillRect(x + forward * 8 - 1 + forward, baseY - 15, 4, 4);
    });
    title(ctx, ['MOON', 'VOLLEY'], 12, '#b48cff', '#2a1a55');
    tag(ctx, 'SPORTS  1-2 PLAYERS', '#b48cff');
  },

  'rooftop-dash'(ctx) {
    bands(ctx, ['#04141c', '#06202a', '#082d38', '#0a3c46', '#0d4d52', '#11615c', '#167a68', '#1c9474']);
    crescent(ctx, 120, 84, 18, 112, 78, 15, '#d8fff0');
    ctx.fillStyle = '#0c3a40';
    [[0, 30, 58], [26, 22, 78], [72, 24, 50], [100, 20, 66], [126, 24, 54]].forEach(([x, width, height]) => {
      ctx.fillRect(x, 180 - height, width, height);
    });
    [[-6, 62, 142, 3], [92, 64, 156, 9]].forEach(([left, width, top, seed]) => {
      ctx.fillStyle = '#041016';
      ctx.fillRect(left, top, width, COVER_HEIGHT - top);
      ctx.fillStyle = '#4be3a0';
      ctx.fillRect(left, top, width, 3);
      for (let column = 0; column * 11 + 12 < width; column++) {
        for (let row = 0; row < 4; row++) {
          const lit = (seed * 31 + column * 17 + row * 7) % 5;
          if (lit > 1) continue;
          ctx.fillStyle = lit === 0 ? '#ffd86b' : '#2f7f86';
          ctx.fillRect(left + 8 + column * 11, top + 9 + row * 10, 5, 6);
        }
      }
    });
    // Speed lines behind the runner, who jumps the gap.
    ctx.fillStyle = '#d8fff0';
    [[10, 100, 30], [2, 112, 40], [14, 124, 28]].forEach(([x, y, width]) => ctx.fillRect(x, y, width, 1));
    Kit.sprite(ctx, RUNNER, { h: '#4aa8ff', c: '#4aa8ff', s: '#ffd9b0', k: '#10102a', d: '#e8f4ff' }, 46, 88, 6);
    title(ctx, ['ROOFTOP', 'DASH'], 12, '#4be3a0', '#04241c');
    tag(ctx, 'RUNNER  1-2 PLAYERS', '#4be3a0');
  },

  'paint-panic'(ctx) {
    const colors = ['#4aa8ff', '#ffcf3f', '#ff4fa3', '#4be3a0'];
    const dark = ['#2f6fae', '#b08e22', '#b3306e', '#2f9a6c'];
    const tile = 15;
    for (let row = 0; row < 14; row++) {
      for (let column = 0; column < 10; column++) {
        // Four areas of color that meet in a rough cross, and a splat in the middle.
        const cx = column - 4.5;
        const cy = row - 8.2;
        let owner = (cx < Math.sin(row * 1.3) * 1.2 ? 0 : 1) + (cy < Math.cos(column * 1.1) * 1.2 ? 0 : 2);
        if (Math.hypot(cx, cy) < 2.3) owner = 0;
        ctx.fillStyle = dark[owner];
        ctx.fillRect(column * tile, row * tile, tile, tile);
        ctx.fillStyle = colors[owner];
        ctx.fillRect(column * tile + 1, row * tile + 1, tile - 2, tile - 2);
      }
    }
    Kit.sprite(ctx, STAR, { y: '#15121f', w: '#15121f' }, 75 - 21 + 2, 104 + 2, 6);
    Kit.sprite(ctx, STAR, { y: '#ffffff', w: '#ffffff' }, 75 - 21, 104, 6);
    [[20, 90, 2], [130, 88, 3], [24, 160, 1], [126, 158, 0]].forEach(([x, y, index]) => {
      Kit.disc(ctx, x, y, 11, '#15121f');
      Kit.disc(ctx, x, y, 8, colors[index]);
      ctx.fillStyle = '#15121f';
      ctx.fillRect(x - 4, y - 2, 2, 4);
      ctx.fillRect(x + 2, y - 2, 2, 4);
    });
    ctx.fillStyle = '#15121f';
    ctx.fillRect(0, 0, COVER_WIDTH, 68);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 68, COVER_WIDTH, 2);
    title(ctx, ['PAINT', 'PANIC'], 12, colors);
    tag(ctx, 'PARTY  1-4 PLAYERS', '#ff5fa2');
  },

  'bug-bash'(ctx) {
    bands(ctx, ['#05040f']);
    sky(ctx, 200, 7, ['#6a64a8', '#3a3470', '#ff8fd0', '#4be3a0']);
    const bug = { a: '#b9ff6b', b: '#46d16a', c: '#0d2a14', d: '#1f8a45' };
    const moth = { a: '#ffd86b', b: '#ffe9b0', c: '#5a1020', r: '#ff4f6d', s: '#ffb0bd' };
    const boss = { a: '#ff8fd0', p: '#a36bff', w: '#f2ecff', k: '#ff3fa0' };
    for (let i = 0; i < 5; i++) Kit.sprite(ctx, MOTH, moth, 14 + i * 26, 70, 2);
    for (let i = 0; i < 6; i++) Kit.sprite(ctx, BUG, bug, 10 + i * 22, 90, 2);
    // A hallucination with its beam out over a hijacked ship.
    const bx = 60;
    for (let row = 0; row < 58; row++) {
      const half = Math.round(4 + row * 0.35);
      ctx.fillStyle = Math.floor(row / 3) % 3 === 0 ? '#a36bff' : Math.floor(row / 3) % 3 === 1 ? '#2a1a5a' : '#5a3aa0';
      ctx.fillRect(bx + 13 - half, 128 + row, half * 2, 1);
    }
    Kit.sprite(ctx, BOSS, boss, bx, 108, 2);
    Kit.sprite(ctx, GHOSTY, { O: '#ff3b5c', W: '#ffc2cc', S: '#ff8fa3', E: '#3a0010', P: '#ffe066' }, bx + 6, 140, 1);
    // The dual fighter: Ghosty and Hook side by side.
    Kit.sprite(ctx, GHOSTY, { O: '#4aa8ff', W: '#f2ecff', S: '#cdbcf7', E: '#1a1030', P: '#ff8fd0' }, 78, 150, 2);
    Kit.sprite(ctx, HOOK, { O: '#ffcf3f', T: '#2fd1b8', V: '#10303a', E: '#fff27a', D: '#1aa08c', H: '#d9dce6' }, 106, 150, 2);
    ctx.fillStyle = '#ffffff';
    [[91, 120], [119, 112], [91, 98]].forEach(([x, y]) => ctx.fillRect(x, y, 1, 6));
    title(ctx, ['BUG', 'BASH'], 12, '#a36bff', '#2a1060');
    tag(ctx, 'SHOOTER  1-2 PLAYERS', '#a36bff');
  },

  'pad-test'(ctx) {
    bands(ctx, ['#0a0c1a', '#0c1024', '#0e142e', '#101838', '#121c42', '#14204c']);
    ctx.fillStyle = '#16335a';
    for (let y = 70; y < 180; y += 10) ctx.fillRect(0, y, COVER_WIDTH, 1);
    for (let x = 5; x < COVER_WIDTH; x += 10) ctx.fillRect(x, 70, 1, 110);
    // The control panel of the cabinet, large, with some buttons lit.
    const MAP_SCALE = 5;
    const x = Math.round((COVER_WIDTH - Kit.MAP_WIDTH * MAP_SCALE) / 2);
    const y = 82;
    ctx.fillStyle = '#060814';
    ctx.fillRect(x - 6, y - 4, Kit.MAP_WIDTH * MAP_SCALE + 12, Kit.MAP_HEIGHT * MAP_SCALE + 12);
    ctx.fillStyle = '#1b2040';
    ctx.fillRect(x - 8, y - 6, Kit.MAP_WIDTH * MAP_SCALE + 12, Kit.MAP_HEIGHT * MAP_SCALE + 12);
    Kit.panel.draw(ctx, x - 2, y, { buttons: [0, 3, 8], stick: 'left', player: 1, scale: MAP_SCALE });
    Kit.text(ctx, 'P1  P2  P3  P4', COVER_WIDTH / 2, 164, { color: '#5ab0ff', align: 'center' });
    title(ctx, ['GAMEPAD', 'TEST'], 12, '#5ab0ff', '#0a1a3a');
    tag(ctx, 'TOOL  1-4 PLAYERS', '#5ab0ff');
  },
};

for (const [id, drawCover] of Object.entries(COVERS)) {
  const canvas = document.createElement('canvas');
  canvas.id = id;
  canvas.width = COVER_WIDTH;
  canvas.height = COVER_HEIGHT;
  document.body.append(canvas);
  drawCover(canvas.getContext('2d'));
}
