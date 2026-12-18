// render-audio.mjs: render the songs (and the effects) of the games to WAV files, to listen to them.
//
// Use: node scripts/render-audio.mjs [--effects] [GAME ...]   (or: just render-audio)
//
// Each song goes through the kit's real mixer (high-pass, limiter) in an
// OfflineAudioContext at 48 kHz, as the cabinet plays it, into
// out/audio/<game>/<song>.wav (16-bit stereo). A song that loops plays its
// intro, then its loop twice, so that the seam is heard. A song with
// intensity layers also gives <song>-top.wav, at its top intensity.
// --effects also renders each effect of the game (with the kit's own) into
// out/audio/<game>/effects/<name>.wav. Each run replaces the game's folder.
// The out/ folder is not in git.
import { mkdirSync, readFileSync, readdirSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHROMIUM_ARGS, loadPlaywright } from './browser.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAMES = join(REPO, 'games');
const OUT = join(REPO, 'out', 'audio');
const args = process.argv.slice(2);
const withEffects = args.includes('--effects');
const only = args.filter((arg) => !arg.startsWith('--'));
const games = readdirSync(GAMES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && existsSync(join(GAMES, entry.name, 'sound.js')))
  .map((entry) => entry.name)
  .filter((name) => !only.length || only.includes(name));
if (only.length && games.length !== only.length) {
  console.error(`render-audio: no game ${only.filter((name) => !games.includes(name)).join(', ')} (a folder of games/ with a sound.js)`);
  process.exit(2);
}

/** In the page: render one job and return the samples as base64 of a 16-bit stereo WAV file. */
async function renderInPage(job) {
  const buffer = await Kit.sound.render(job);
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const n = buffer.length;
  const view = new DataView(new ArrayBuffer(44 + n * 4));
  const word = (at, text) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); view.setUint32(4, 36 + n * 4, true); word(8, 'WAVE'); word(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * 4, true);
  view.setUint16(32, 4, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 2; c++) view.setInt16(44 + i * 4 + c * 2, Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 32767), true);
  }
  const bytes = new Uint8Array(view.buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

const { chromium } = await loadPlaywright('render-audio');
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
for (const game of games) {
  const page = await browser.newPage();
  await page.goto('about:blank');
  for (const file of [join(GAMES, '.kit', 'kit-audio.js'), join(GAMES, game, 'sound.js')]) {
    await page.addScriptTag({ content: readFileSync(file, 'utf8') });
  }
  const { songs, effects } = await page.evaluate(() => ({
    songs: Object.values(Kit.sound.library.songs).map((song) => ({
      name: song.name, seconds: song.seconds, loopSeconds: song.loopSeconds, tail: song.tail,
      top: Math.max(...song.channels.map((channel) => channel.layer)),
    })),
    effects: Object.values(Kit.sound.library.effects).map((effect) => ({ name: effect.name, duration: effect.duration })),
  }));
  // A new render replaces the game's folder, so that no file of an old song is left to mislead.
  const folder = join(OUT, game);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(join(folder, 'effects'), { recursive: true });
  const jobs = [];
  for (const song of songs) {
    const seconds = song.seconds + song.loopSeconds + song.tail + 0.5;
    jobs.push({ file: join(folder, `${song.name}.wav`), job: { seconds, song: song.name } });
    if (song.top > 0) jobs.push({ file: join(folder, `${song.name}-top.wav`), job: { seconds, song: song.name, intensity: song.top } });
  }
  if (withEffects) {
    for (const effect of effects) jobs.push({ file: join(folder, 'effects', `${effect.name}.wav`), job: { seconds: effect.duration + 0.3, effects: [{ name: effect.name, at: 0.05 }] } });
  }
  for (const { file, job } of jobs) {
    writeFileSync(file, Buffer.from(await page.evaluate(renderInPage, job), 'base64'));
    console.log(`${file.slice(REPO.length + 1)}  ${job.seconds.toFixed(1)} s`);
  }
  await page.close();
}
await browser.close();
