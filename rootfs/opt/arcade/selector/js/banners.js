// banners.js: short messages. On the menu they are at the top center; in a
// game they are small and in the top-left corner (menu.css, "banners").

const timers = {};

/** Show the banner with this id for `ms` milliseconds; `text` replaces its content. */
export function showBanner(id, ms, text) {
  const banner = document.getElementById(id);
  if (text) banner.textContent = text;
  banner.hidden = false;
  clearTimeout(timers[id]);
  timers[id] = setTimeout(() => { banner.hidden = true; }, ms);
}

/** Hide the banner with this id now. */
export function hideBanner(id) {
  clearTimeout(timers[id]);
  document.getElementById(id).hidden = true;
}
