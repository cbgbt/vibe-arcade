// api.js: the calls from the menu to the kiosk server.

/** Return the text of the game list, or null when the server did not answer. */
export async function fetchGamesText() {
  try {
    return await (await fetch('/games.json')).text();
  } catch {
    return null;
  }
}

/** Return the kiosk status (gamepads, addresses, the kiosk version, the last game update), or null. */
export async function fetchStatus() {
  try {
    return await (await fetch('/api/status')).json();
  } catch {
    return null;
  }
}

/** Send a command to the server. The server refuses a POST without the X-Arcade header. */
export async function post(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Arcade': '1' },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || response.statusText);
  return result;
}
