// make-demo.mjs: record the demo video of Paint Panic as games/paint-panic/demo.webm.
//
// Use: node games/.make/make-demo.mjs
// It needs Playwright (set PLAYWRIGHT to the folder of the playwright-core
// module if Node cannot find it), a Chromium (set CHROMIUM to its path if
// Playwright has none), and an ffmpeg with the libvpx encoder (set FFMPEG to
// its path; the ffmpeg that Playwright installs is sufficient).
//
// The script opens the real game, starts a round with four robots, and moves
// the game itself in exact steps, so that the video has no lost frames. Each
// frame is the game screen at 640 x 360 (docs/game-standard.md). The video
// starts and ends in black, so that the loop on the menu has no jump.
import { spawnSync } from 'node:child_process';
import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FPS = 30;
const SKIP_SECONDS = 4;         // Part of the round before the video starts.
const VIDEO_SECONDS = 15;
const FADE_FRAMES = 10;
const SCALE = 2;                // 320 x 180 game pixels to 640 x 360.
const FRAMES_PER_BATCH = 60;
const here = dirname(fileURLToPath(import.meta.url));
const game = join(here, '..', 'paint-panic');
const modulePath = process.env.PLAYWRIGHT ? pathToFileURL(join(process.env.PLAYWRIGHT, 'index.mjs')).href : 'playwright-core';
const { chromium } = await import(modulePath);

// --password-store=basic: the test browser must not ask the desktop's keyring for a key.
const browser = await chromium.launch({ args: ['--password-store=basic'], ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const page = await browser.newPage();
// Stop the game's own frame loop: this script alone moves the game, so the
// loop does not move it on between two batches of frames (a jump every 2 s).
await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
await page.goto(pathToFileURL(join(game, 'index.html')).href);

// Start a round of four robots and go to the part where the video starts.
await page.evaluate(({ skipSteps }) => {
  startRound([false, false, false, false]);
  for (let i = 0; i < skipSteps; i++) update(1 / 60);
}, { skipSteps: SKIP_SECONDS * 60 });

const workFolder = await mkdtemp(join(tmpdir(), 'paint-panic-demo-'));
const framesFile = join(workFolder, 'frames.mjpeg');
const jpegs = await open(framesFile, 'w');
const total = VIDEO_SECONDS * FPS;
for (let first = 0; first < total; first += FRAMES_PER_BATCH) {
  const frames = await page.evaluate(({ first, count, total, fadeFrames, scale, stepsPerFrame }) => {
    const screen = document.querySelector('canvas');
    const large = document.createElement('canvas');
    large.width = screen.width * scale;
    large.height = screen.height * scale;
    const ctx = large.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const out = [];
    for (let frame = first; frame < first + count; frame++) {
      for (let i = 0; i < stepsPerFrame; i++) update(1 / 60);
      draw();
      ctx.drawImage(screen, 0, 0, large.width, large.height);
      const fromEdge = Math.min(frame, total - 1 - frame);
      if (fromEdge < fadeFrames) {
        ctx.fillStyle = `rgb(0 0 0 / ${1 - fromEdge / fadeFrames})`;
        ctx.fillRect(0, 0, large.width, large.height);
      }
      out.push(large.toDataURL('image/jpeg', 1).split(',')[1]);
    }
    return out;
  }, { first, count: Math.min(FRAMES_PER_BATCH, total - first), total, fadeFrames: FADE_FRAMES, scale: SCALE, stepsPerFrame: 60 / FPS });
  for (const frame of frames) await jpegs.write(Buffer.from(frame, 'base64'));
}
await jpegs.close();
await browser.close();

// Encode the frames (JPEG pictures, one after the other in one file) as VP8.
const result = spawnSync(process.env.FFMPEG || 'ffmpeg', [
  '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', framesFile,
  '-c:v', 'libvpx', '-b:v', '2M', '-crf', '6', '-deadline', 'good', '-pix_fmt', 'yuv420p', '-an',
  join(game, 'demo.webm'),
], { stdio: 'inherit' });
await rm(workFolder, { recursive: true });
if (result.status !== 0) process.exit(1);
console.log(join(game, 'demo.webm'));
