// Exercise both input paths through the actual menu and focused game frame.
import assert from 'node:assert/strict';

export async function checkMenu(browser, base) {
  const page = await browser.newPage();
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
    await page.goto(base);
    await page.waitForSelector('.info-title', { state: 'attached' });
    assert.equal(await page.evaluate(() => ArcadeKeys.player), 0, 'an idle keyboard or pad does not change cabinet hints');
    await page.keyboard.press('KeyJ');
    const playKey = page.locator('#hint-play kbd:visible');
    assert.equal(await playKey.innerText(), 'J');
    await page.keyboard.press('KeyD');
    assert.match(await page.locator('#count').innerText(), /^02/);
    await page.keyboard.press('KeyA');
    assert.match(await page.locator('#count').innerText(), /^01/);
    await page.keyboard.press('KeyJ');
    const game = page.frameLocator('#stage iframe');
    await game.locator('canvas').waitFor();
    await page.waitForFunction(() => document.activeElement === document.querySelector('#stage iframe'));
    const frame = page.frames().find((f) => f.url().includes('/games/moon-volley/'));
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
    await page.keyboard.press('ArrowRight');
    assert.match(await playKey.innerText(), /Num 1.*Enter/i);
    await page.keyboard.press('Numpad1');
    await game.locator('canvas').waitFor();
    await page.waitForFunction(() => document.activeElement === document.querySelector('#stage iframe'));
    await page.keyboard.press('Escape');
    await page.locator('body.mode-menu').waitFor();
    assert.match(await playKey.innerText(), /Num 1/i, 'returning by Escape keeps the keyboard view');
  } finally {
    await page.close();
  }
}
