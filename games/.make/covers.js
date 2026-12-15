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
const ROCK = ['..gggg..', '.gghggg.', 'gghggggg', 'gggggdgg', 'ggdggggg', '.gggggd.', '..gddd..'];
const CATCHER = [
  'c..............c', 'cc............cc', 'cccccccccccccccc', '.cccccccccccccc.', '..bbbbbbbbbbbb..',
  '..bwkbbbbbbwkb..', '..bbbbbbbbbbbb..', '..dd.dd..dd.dd..', '...dd......dd...',
];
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

const COVERS = {
  'star-catcher'(ctx) {
    bands(ctx, ['#0b0b2a', '#141040', '#23155a', '#3a1c6e', '#5a2479', '#7e2f7c', '#a8407c', '#d0567a']);
    sky(ctx, 150, 7, ['#ffffff', '#8f86c9']);
    // Rays behind the big star.
    ctx.fillStyle = 'rgb(255 207 63 / 22%)';
    for (let i = -3; i <= 3; i++) ctx.fillRect(75 + i * 14 - 3, 60, 6, 110);
    Kit.sprite(ctx, STAR, { y: '#b37a12', w: '#b37a12' }, 75 - 28 + 2, 82 + 2, 8);
    Kit.sprite(ctx, STAR, { y: '#ffcf3f', w: '#fff6c8' }, 75 - 28, 82, 8);
    Kit.sprite(ctx, STAR, { y: '#58f0e6', w: '#ffffff' }, 14, 70, 3);
    for (let i = 1; i <= 5; i++) { ctx.fillStyle = '#2aa6c9'; ctx.fillRect(22 - i * 2, 66 - i * 4, 2, 3); }
    Kit.sprite(ctx, STAR, { y: '#ffcf3f', w: '#fff6c8' }, 118, 64, 2);
    Kit.sprite(ctx, ROCK, { g: '#8a8fa8', h: '#c4c8dc', d: '#565a72' }, 112, 112, 3);
    ctx.fillStyle = '#2b1452';
    for (let x = 0; x < COVER_WIDTH; x += 2) {
      const height = 26 + Math.round(8 * Math.sin(x / 20) + 5 * Math.sin(x / 9 + 2));
      ctx.fillRect(x, 180 - height, 2, height);
    }
    Kit.sprite(ctx, CATCHER, { b: '#5ab0ff', c: '#bfe2ff', w: '#fff', k: '#10102a', d: '#2b2b4a' }, 75 - 40, 132, 5);
    title(ctx, ['STAR', 'CATCHER'], 12, '#ffcf3f', '#3a1060');
    tag(ctx, 'ARCADE  1-2 PLAYERS', '#ffcf3f');
  },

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
    [[30, '#1f7fa6', '#58e0ff', 1], [120, '#b3601a', '#ffa23f', -1]].forEach(([x, dark, light, forward]) => {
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
    Kit.sprite(ctx, RUNNER, { h: '#5ad1ff', c: '#5ad1ff', s: '#ffd9b0', k: '#10102a', d: '#e8f4ff' }, 46, 88, 6);
    title(ctx, ['ROOFTOP', 'DASH'], 12, '#4be3a0', '#04241c');
    tag(ctx, 'RUNNER  1-2 PLAYERS', '#4be3a0');
  },

  'paint-panic'(ctx) {
    const colors = ['#ff5fa2', '#3fd8ff', '#ffd23f', '#6be36b'];
    const dark = ['#b33a6e', '#2590ad', '#b08e22', '#3f9a3f'];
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

  'pad-test'(ctx) {
    bands(ctx, ['#0a0c1a', '#0c1024', '#0e142e', '#101838', '#121c42', '#14204c']);
    ctx.fillStyle = '#16335a';
    for (let y = 70; y < 180; y += 10) ctx.fillRect(0, y, COVER_WIDTH, 1);
    for (let x = 5; x < COVER_WIDTH; x += 10) ctx.fillRect(x, 70, 1, 110);
    // One large gamepad with some buttons lit.
    const x = 15;
    const y = 96;
    ctx.fillStyle = '#5ab0ff';
    ctx.fillRect(x + 8, y - 8, 30, 6);
    ctx.fillStyle = '#3a4166';
    ctx.fillRect(x + 82, y - 8, 30, 6);
    ctx.fillStyle = '#060814';
    ctx.fillRect(x + 4, y + 3, 120, 54);
    ctx.fillRect(x + 1, y + 6, 126, 48);
    ctx.fillStyle = '#2a315a';
    ctx.fillRect(x + 2, y, 116, 52);
    ctx.fillRect(x, y + 3, 120, 46);
    ctx.fillStyle = '#3a4166';
    ctx.fillRect(x + 18, y + 10, 10, 30);
    ctx.fillRect(x + 8, y + 20, 30, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 18, y + 10, 10, 10);
    ctx.fillStyle = '#3a4166';
    ctx.fillRect(x + 46, y + 14, 10, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 64, y + 14, 10, 4);
    [[97, 12, '#ffd23f'], [87, 22, '#3a4166'], [107, 22, '#ff5a5a'], [97, 32, '#6be36b']].forEach(([dx, dy, color]) => {
      Kit.disc(ctx, x + dx, y + dy, 5, color);
    });
    Kit.disc(ctx, x + 48, y + 36, 7, '#0d1026');
    Kit.disc(ctx, x + 50, y + 34, 4, '#7d86b8');
    Kit.disc(ctx, x + 72, y + 36, 7, '#0d1026');
    Kit.disc(ctx, x + 72, y + 36, 4, '#7d86b8');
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
