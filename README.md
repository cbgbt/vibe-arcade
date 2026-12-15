# gamepi: the office Pi game kiosk

This repo builds the SD card for the office Raspberry Pi 5. The Pi starts in a
full-screen game menu that USB gamepads control. No keyboard or mouse is
necessary.

## Principles

- **The card is built, not set up by hand.** One command makes the image and
  one command writes the card, so a card that fails is replaced in minutes.
- **The kiosk works with no network.** All software is in the image. The
  network is only for an admin who uses SSH.
- **A USB port is a player.** The player number of a gamepad comes from the
  port it is in, and that map is one file in this repo. It does not depend on
  which gamepad a person presses first.
- **A game is a folder.** A folder with an `index.html` is a game. There is
  no shared list to edit.
- **Secrets stay out of git and out of the image.** The Wi-Fi password and
  SSH keys are in `config/site.env` and go on the card when it is written.

## Use

Tools: `just`, `qemu-user-static-aarch64` (build), `qemu-system-aarch64-core`
(VM test). The scripts use `sudo` to mount images and to write the card.

| Command | Result |
| --- | --- |
| `just build` | Makes `out/gamepi.img`. The first build downloads the OS and installs packages (some minutes). Later builds take seconds. |
| `just flash /dev/sdX` | Erases the card, writes the image, checks it, and adds the site settings. |
| `just usb /run/media/$USER/DRIVE` | Puts `games/` on a USB drive as `arcade-games/`. |
| `just dev` | Runs the menu and the games on this computer at <http://localhost:8080/>. |
| `just vm-prepare`, `just vm-start` | Starts the image in QEMU. See "Test in a VM". |
| `just players gamepi.local` | Copies the player order from the Pi into `config/players.json`. |

Before the first `just flash`, copy `config/site.env.example` to
`config/site.env` and fill it in.

## Add or change games

A game is a folder in `games/` with these files:

- `index.html`: the game. It must work from a local web server with no network.
- `game.json` (optional): `{ "title": "...", "players": "1-2", "description": "...", "thumb": "thumb.png" }`
- `thumb.png` or `thumb.svg` (optional): the picture on the menu, 16:9.

There are two procedures to put games on the Pi:

1. **USB drive.** Run `just usb FOLDER`, then put the drive in the Pi. The Pi
   makes its games the same as the `arcade-games` folder on the drive and
   shows a message on the menu. Games that are not on the drive are removed.
   A drive without an `arcade-games` folder is ignored. With no drive, the
   games stay as they are.
2. **New card.** Put the card in this computer and run `just flash /dev/sdX`.

What a game gets from the kiosk:

- `navigator.getGamepads()[0]` is always Player 1 and `[1]` is Player 2. All
  gamepads have the "standard" mapping (A is button 0, Select 8, Start 9,
  d-pad 12 to 15).
- Start + Select held for 2 seconds closes the game. A game must not use
  that chord.
- The pointer is hidden.

## Player order

The kiosk server reads the gamepads (`arcade_pads.py`) and gives each USB
port a player number. `shim.js` gives that order to the games.
The map is `config/players.json`:

```json
{ "ports": { "platform-xhci-hcd.0-usb-0:1": 1, "platform-xhci-hcd.1-usb-0:1": 2 } }
```

A port that is not in the map gets the lowest free number, in sorted port
order. Thus the order is stable also with an empty map, but which physical
port is Player 1 is not known until it is measured on the Pi.

To measure and save it one time:

1. On the Pi, connect the gamepads. On the menu, hold Start + Select for
   2 seconds to open the kiosk settings.
2. Select **Set player order**. Each player presses A in turn.
   The Pi saves the map in `/var/lib/arcade/players.json` and uses it
   immediately.
3. On this computer, run `just players gamepi.local` and commit
   `config/players.json`. Each new card then has the map.

The **Gamepad Test** game shows what each player's gamepad sends.

A gamepad model with a button layout that is wrong can get its own table in
`config/pads.json`, keyed by USB id:

```json
{ "0079:0011": { "buttons": { "0x120": "top", "0x121": "right", "0x122": "bottom", "0x123": "left", "0x128": "select", "0x129": "start" } } }
```

Button names: `bottom` `right` `left` `top` `l1` `r1` `l2` `r2` `select`
`start` `home` `l3` `r3`.

## Admin

- **SSH:** `ssh pi@gamepi.local`. Keys only. User `pi` has no password and
  uses `sudo` without one.
- **Kiosk settings:** on the menu, hold Start + Select for 2 seconds (or
  press F1 on a keyboard). It shows the address and the gamepads, and can
  restart or shut down the Pi. Use **Shut down the Pi** before you remove
  power.
- **Leave the kiosk:** connect a keyboard and press Alt+F4. The desktop
  shows.
- **Stop the kiosk at boot:** put a `#` before the line in
  `/home/pi/.config/labwc/autostart` and restart.
- **Logs:** `journalctl -u arcade-server -u 'arcade-usb-sync@*'`

## Test in a VM

`just vm-prepare` copies the image and adds a Debian kernel. `just vm-start`
starts it in QEMU as a generic arm64 machine. `just vm-shot FILE` saves a
screenshot and `just vm-ssh` opens a shell. The VM has test gamepads at
`/opt/arcade-test/fake-pads`.

QEMU has no Raspberry Pi 5 machine. The VM tests all the software above the
kernel: login, the desktop, Chromium, the menu, the gamepad service, and the
USB game update. It does not test the Pi firmware, the Pi kernel, Wi-Fi,
HDMI sound, or the partition resize at first boot.

## Layout

| Path | Content |
| --- | --- |
| `config/base-image.env` | The official OS image and its checksum. |
| `config/players.json`, `config/pads.json` | Player order and gamepad button tables. |
| `config/site.env` | Site settings and secrets. Not in git. |
| `games/` | The games. |
| `rootfs/` | Files that go on the Pi at the same path. |
| `rootfs/opt/arcade/bin/` | `arcade-server`, `arcade_pads.py`, `arcade-kiosk`, `arcade-usb-sync`. |
| `rootfs/opt/arcade/selector/` | The menu page and `shim.js`. |
| `scripts/` | Build, flash and VM scripts. |

## Design choices

| First idea | This repo | Reason |
| --- | --- | --- |
| Flash with Raspberry Pi Imager, then run a setup script on the Pi | A built image | The stock image has no Chromium, so a setup script needs the network at first boot. A built image starts in the menu with no network and can be tested in a VM. |
| `games.json` file that lists the games | The server makes `/games.json` from the game folders | A USB update or a copy cannot leave the list and the folders different. |
| Games arrive by `git pull` on a timer | USB drive, or a new card | There is no games repo yet, and the office network is not necessary. |
| Games read gamepads from the browser | The server reads the gamepads and binds USB ports to players; `shim.js` supplies `navigator.getGamepads()` | The browser gives no stable order for two gamepads, and it cannot see USB ports. |
| Exit chord only | Exit chord, plus kiosk settings with a clean shutdown | A power cut during a write can damage the card. |
