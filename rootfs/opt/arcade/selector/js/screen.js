// screen.js: the TV in the menu that shows the game with the focus.
//
// The screen shows the game's cover first. When the focus stays on the game
// for a short time, the screen shows the game's demo: the game itself in
// attract mode, or a video (docs/game-standard.md). Only one demo is alive
// at a time, and a demo never gets input.

import { accentOf, coverElement } from './cover.js';

const DWELL_MS = 1000;   // How long the focus stays on a game before its demo starts.

/** Make the screen in the element `root`. */
export function createScreen(root) {
  root.innerHTML = `
    <div class="screen-glass">
      <div class="screen-cover"></div>
      <div class="screen-live"></div>
      <div class="screen-static"></div>
      <div class="screen-shine"></div>
      <span class="screen-badge ui-label ui-blink">Demo</span>
    </div>`;
  const cover = root.querySelector('.screen-cover');
  const live = root.querySelector('.screen-live');
  const noise = root.querySelector('.screen-static');
  noise.style.backgroundImage = `url(${noisePicture()})`;
  let timer = 0;

  /** Remove the demo that is alive, if there is one. */
  function stopDemo() {
    clearTimeout(timer);
    root.classList.remove('is-live');
    live.replaceChildren();
  }

  function startDemo(demo) {
    let player;
    if (demo.type === 'video') {
      player = document.createElement('video');
      player.muted = true;
      player.loop = true;
      player.autoplay = true;
      player.playsInline = true;
      player.addEventListener('playing', () => root.classList.add('is-live'), { once: true });
    } else {
      player = document.createElement('iframe');
      // A demo does not take the focus; the shim gives it no gamepads and no sound.
      player.tabIndex = -1;
      player.scrolling = 'no';
      player.setAttribute('aria-hidden', 'true');
      player.addEventListener('load', () => {
        root.classList.add('is-live');
        window.focus();
      }, { once: true });
    }
    player.src = demo.src;
    live.replaceChildren(player);
  }

  return {
    /**
     * Show `game`: its cover now, and its demo after the dwell time. A blocked
     * game shows its cover in gray and never its demo: its page does not load.
     */
    show(game) {
      stopDemo();
      root.style.setProperty('--accent', accentOf(game));
      root.classList.toggle('is-blocked', Boolean(game.blocked));
      cover.replaceChildren(coverElement(game));
      // Start the "channel change" static again.
      noise.classList.remove('is-on');
      void noise.offsetWidth;
      noise.classList.add('is-on');
      if (game.demo && !game.blocked) timer = setTimeout(() => startDemo(game.demo), DWELL_MS);
    },
    /** Show nothing and stop the demo. */
    clear() {
      stopDemo();
      cover.replaceChildren();
    },
  };
}

/** Return a small picture of random gray dots, as a data URL, for the static. */
function noisePicture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const draw = canvas.getContext('2d');
  const dots = draw.createImageData(64, 64);
  for (let i = 0; i < dots.data.length; i += 4) {
    const gray = Math.random() * 255;
    dots.data[i] = dots.data[i + 1] = dots.data[i + 2] = gray;
    dots.data[i + 3] = 255;
  }
  draw.putImageData(dots, 0, 0);
  return canvas.toDataURL();
}
