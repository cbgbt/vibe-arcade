// make-covers.mjs: save the cover of each sample game as games/<id>/cover.png.
//
// Use: node games/.make/make-covers.mjs
// It needs Playwright (set PLAYWRIGHT to the folder of the playwright-core
// module if Node cannot find it) and a Chromium (set CHROMIUM to its path if
// Playwright has none). It opens covers.html from the folder, scales each
// 150 x 200 drawing by 4 without smoothing, and writes the PNG files.
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCALE = 4;
const here = dirname(fileURLToPath(import.meta.url));
const modulePath = process.env.PLAYWRIGHT ? pathToFileURL(join(process.env.PLAYWRIGHT, 'index.mjs')).href : 'playwright-core';
const { chromium } = await import(modulePath);

// --password-store=basic: the test browser must not ask the desktop's keyring for a key.
const browser = await chromium.launch({ args: ['--password-store=basic'], ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const page = await browser.newPage();
await page.goto(pathToFileURL(join(here, 'covers.html')).href);
const covers = await page.evaluate((scale) => [...document.querySelectorAll('canvas')].map((small) => {
  const large = document.createElement('canvas');
  large.width = small.width * scale;
  large.height = small.height * scale;
  const ctx = large.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, large.width, large.height);
  return { id: small.id, png: large.toDataURL('image/png').split(',')[1] };
}), SCALE);
for (const { id, png } of covers) {
  const file = join(here, '..', id, 'cover.png');
  await writeFile(file, Buffer.from(png, 'base64'));
  console.log(file);
}
await browser.close();
