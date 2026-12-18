// make-splash.mjs: draw the pictures of the boot splash.
//
// The boot splash is a Plymouth theme (rootfs/usr/share/plymouth/themes/arcade).
// Its script moves a few pictures; this tool draws those pictures with the
// fonts and colors of the kiosk's design system, so the boot looks like the
// title screen of the menu. It also draws wallpaper.png, the still picture
// that the desktop shows for the moment between the splash and the menu.
//
// Run it after a change to the look: node scripts/make-splash.mjs
// It needs Playwright with Chromium; set PLAYWRIGHT to the folder of a
// project that has it installed.
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import os from 'os';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(repo, 'rootfs/usr/share/plymouth/themes/arcade');
const fonts = path.join(repo, 'rootfs/opt/arcade/selector/ui/fonts');
const require = createRequire(`${process.env.PLAYWRIGHT || repo}/`);
const { chromium } = require('playwright');

// The splash is drawn for a 1920 x 1080 screen; the theme script scales it.
const WIDTH = 1920;
const HEIGHT = 1080;
const HORIZON = 562;   // The same share of the height as the menu's horizon.

const css = `
  @font-face { font-family: Display; src: url("file://${fonts}/PressStart2P-Regular.ttf"); }
  * { margin: 0; box-sizing: border-box; }
  html, body { background: transparent; }
  .piece { position: absolute; left: 0; top: 0; }
  #logo { padding: 60px 80px; font: 400 110px/1.1 Display; color: transparent; white-space: nowrap;
    background: linear-gradient(180deg, #fff 0%, #2de2e6 38%, #5b2cff 50%, #ff3d9a 62%, #ffd23f 100%);
    -webkit-background-clip: text; background-clip: text;
    filter: drop-shadow(6px 6px 0 #2a0f6b) drop-shadow(6px 6px 0 #2a0f6b) drop-shadow(0 0 50px rgb(255 61 154 / 55%)); }
  #sun { width: 480px; height: 240px; border-radius: 240px 240px 0 0; overflow: hidden;
    background: linear-gradient(180deg, #ffd23f 0%, #ff7a2f 45%, #ff3d9a 100%);
    -webkit-mask-image: repeating-linear-gradient(180deg, #000 0 26px, transparent 26px 34px), linear-gradient(180deg, #000 0 52%, transparent 52%);
    -webkit-mask-composite: source-over; }
  #floor { display: block; }
  #loading { padding: 12px 16px; font: 400 34px/1 Display; color: #ffd23f; white-space: nowrap; text-shadow: 4px 4px 0 #4a2a00; }
  .block { width: 36px; height: 36px; }
  #block-on { background: #ffd23f; box-shadow: inset -6px -6px 0 #c98a00; }
  #block-off { background: #1b1239; box-shadow: inset 0 0 0 4px #4a35a0; }
  #wallpaper { width: ${WIDTH}px; height: ${HEIGHT}px; background: #07060f; }
`;

const pieces = `
  <div class="piece" id="logo">VIBE ARCADE</div>
  <div class="piece" id="sun"></div>
  <canvas class="piece" id="floor" width="${WIDTH}" height="${HEIGHT - HORIZON}"></canvas>
  <div class="piece" id="loading">NOW LOADING</div>
  <div class="piece block" id="block-on"></div>
  <div class="piece block" id="block-off"></div>
`;

/** Draw the floor on each canvas with the id "floor": a grid of lines that go to one point on the horizon. */
function drawFloors() {
  for (const canvas of document.querySelectorAll('canvas#floor')) {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const glow = ctx.createLinearGradient(0, 0, 0, height * 0.45);
    glow.addColorStop(0, '#2a0d4a');
    glow.addColorStop(1, '#07060f');
    ctx.fillStyle = '#07060f';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height * 0.45);
    ctx.strokeStyle = '#ff3d9a';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.85;
    for (let i = -14; i <= 14; i++) {
      ctx.beginPath();
      ctx.moveTo(width / 2 + i * 26, 0);
      ctx.lineTo(width / 2 + i * 420, height);
      ctx.stroke();
    }
    for (let depth = 1; depth <= 14; depth++) {
      const y = height / (15 - depth) ** 1.35;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#2de2e6';
    ctx.shadowColor = '#2de2e6';
    ctx.shadowBlur = 18;
    ctx.fillRect(0, 0, width, 4);
  }
}

// The page is a file, so that it can load the font files.
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'splash-'));
const show = async (page, html) => {
  fs.writeFileSync(path.join(work, 'page.html'), `<!doctype html><meta charset="utf-8">${html}`);
  await page.goto(`file://${work}/page.html`);
  await page.evaluate(() => document.fonts.load('20px Display'));
  await page.evaluate(drawFloors);
};

// --password-store=basic: the test browser must not ask the desktop's keyring for a key.
const browser = await chromium.launch({ args: ['--password-store=basic'] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
await show(page, `<style>${css}</style>${pieces}`);
for (const id of ['logo', 'sun', 'floor', 'loading', 'block-on', 'block-off']) {
  // Show one piece at a time, so that no piece is in the picture of another.
  await page.evaluate((shown) => {
    for (const el of document.querySelectorAll('.piece')) el.style.visibility = el.id === shown ? 'visible' : 'hidden';
  }, id);
  await page.locator(`#${id}`).screenshot({ path: path.join(out, `${id}.png`), omitBackground: true });
}

// The still picture: the splash as it is at the end of the sun's rise, without the loading line.
const size = async (id) => page.locator(`#${id}`).boundingBox();
const logo = await size('logo');
const sun = await size('sun');
await show(page, `<style>${css}
  #wallpaper > * { position: absolute; }
  #wallpaper #sun { left: ${(WIDTH - sun.width) / 2}px; top: ${HORIZON - sun.height}px; }
  #wallpaper #floor { left: 0; top: ${HORIZON}px; }
  #wallpaper #logo { left: ${(WIDTH - logo.width) / 2}px; top: ${HEIGHT * 0.19 - logo.height / 2}px; }
</style><div id="wallpaper"><div id="sun"></div><canvas id="floor" width="${WIDTH}" height="${HEIGHT - HORIZON}"></canvas><div id="logo">VIBE ARCADE</div></div>`);
await page.screenshot({ path: path.join(out, 'wallpaper.png') });
await browser.close();
fs.rmSync(work, { recursive: true });
console.log(`Splash pictures are in ${path.relative(repo, out)}`);
