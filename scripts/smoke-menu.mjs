import assert from 'node:assert/strict';

export function collectPageErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  return errors;
}

export async function checkMenu(browser, base) {
  const page = await browser.newPage();
  const errors = collectPageErrors(page);
  page.setDefaultTimeout(6000);
  try {
    // Use the browser gamepad path even on a host with USB pads attached.
    await page.route('**/api/pads/stream', (route) => route.fulfill({ contentType: 'text/event-stream', body: 'data: {"managed":false}\n\n' }));
    await page.addInitScript(() => {
      if (parent === window) {
        window.testPad = { id: 'Test pad', index: 0, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
      }
      navigator.getGamepads = () => [parent.testPad, null, null, null];
    });
    const [games] = await Promise.all([
      page.waitForResponse('**/games.json').then((response) => response.json()), page.goto(base),
    ]);
    const position = async () => Number.parseInt(await page.locator('#count').innerText(), 10);
    async function selectGame(id, left, right) {
      const index = games.findIndex((game) => game.id === id);
      assert.notEqual(index, -1, `missing menu game: ${id}`);
      const steps = index + 1 - await position();
      for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps < 0 ? left : right);
      return games[index];
    }
    async function launch(game, key) {
      await page.keyboard.press(key);
      await page.frameLocator('#stage iframe').locator('canvas').waitFor();
      await page.waitForFunction(() => document.activeElement === document.querySelector('#stage iframe'));
      const frame = page.frame({ url: new URL(game.path, base).href });
      assert.ok(frame, `expected ${game.id} in the game frame`);
      return frame;
    }
    await page.waitForSelector('.info-title', { state: 'attached' });
    assert.equal(await page.evaluate(() => ArcadeKeys.player), 0, 'an idle keyboard or pad does not change cabinet hints');
    await page.keyboard.press('KeyJ');
    const playKey = page.locator('#hint-play kbd:visible');
    assert.equal(await playKey.innerText(), 'J');
    const start = await position();
    await page.keyboard.press('KeyD');
    assert.equal(await position(), start + 1);
    await page.keyboard.press('KeyA');
    assert.equal(await position(), start);
    const moon = await selectGame('moon-volley', 'KeyA', 'KeyD');
    const frame = await launch(moon, 'KeyJ');
    assert.equal(await frame.evaluate(() => ArcadeKeys.player), 1, 'the game inherits the menu hints');
    await page.keyboard.press('Enter');
    await frame.waitForFunction(() => lobby.joined[1] && !lobby.joined[0]);
    const setButton = (index, down) => page.evaluate(([i, pressed]) => { window.testPad.buttons[i].pressed = pressed; }, [index, down]);
    await setButton(0, true);
    await frame.waitForFunction(() => lobby.joined[0] && lobby.joined[1] && !ArcadeKeys.player);
    await setButton(0, false);
    await setButton(8, true);
    await setButton(9, true);
    await page.locator('#hold:not([hidden])').waitFor();
    await page.locator('body.mode-menu').waitFor();
    await setButton(8, false);
    await setButton(9, false);
    await page.locator('#hint-play svg').waitFor();
    assert.equal(await playKey.count(), 0, 'cabinet hints return with the cabinet exit chord');
    const padTest = await selectGame('pad-test', 'ArrowLeft', 'ArrowRight');
    assert.match(await playKey.innerText(), /Num 1.*Enter/i);
    await launch(padTest, 'Numpad1');
    await page.keyboard.press('Escape');
    await page.locator('body.mode-menu').waitFor();
    assert.match(await playKey.innerText(), /Num 1/i, 'returning by Escape keeps the keyboard view');
  } catch (error) {
    errors.push(error.message);
  } finally {
    await page.close();
  }
  if (errors.length) throw new Error(errors.join('\n  '));
}
