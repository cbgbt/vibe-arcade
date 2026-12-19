# Vibe Arcade

Vibe Arcade is the game kiosk of the office arcade cabinet. This repo builds
the SD card for the cabinet's Raspberry Pi 5. The Pi starts in a full-screen
game menu that the cabinet's two control panels operate. No keyboard or
mouse is necessary.

`gamepi` is the network name of the Pi and the name of the image file. It
is a setting in `config/site.env`, not the name of the product.

## Principles

- **The card is built, not set up by hand.** One command makes the image and
  one command writes the card, so a card that fails is replaced in minutes.
- **The kiosk works with no network.** All software is in the image. With a
  network, the Pi also gets new games from the repository. The Pi has no
  SSH server: an admin uses a keyboard at the cabinet.
- **A USB port is a player.** The player number of a control panel comes
  from the USB port it is in, and that map is one file in this repo. It does
  not depend on which panel a person presses first.
- **Show the button, do not name it.** The cabinet's buttons have no labels,
  so each screen shows a map of the panel with the button lit.
- **Levels are measured.** Each game's music and effects have a target
  loudness, and a meter fails a sound that is outside it.
- **A game is a folder.** A folder with an `index.html` is a game. There is
  no shared list to edit.
- **Secrets stay out of git and out of the image.** The Wi-Fi password is
  in `config/site.env` and goes on the card when it is written.

## Use

Tools: `just`, `qemu-user-static-aarch64` (build), `qemu-system-aarch64-core`
(VM test), `node` (checks). The scripts use `sudo` to mount images and to
write the card. The loudness meter and the tools that draw pictures also
need Playwright with Chromium; each tool says what to set when it is absent.

| Command | Result |
| --- | --- |
| `just build` | Makes `out/gamepi.img`. The first build downloads the OS and installs packages (some minutes). Later builds take seconds. |
| `just flash /dev/sdX` | Erases the card, writes the image, checks it, and adds the site settings. |
| `just usb /run/media/$USER/DRIVE` | Puts `games/` on a USB drive as `arcade-games/`. |
| `just check` | Examines the games against the standard, tests the game kit and the games, and examines all scripts for syntax errors. |
| `just check-slow` | Runs the slow tests of the games (about 50 s): for example, that each course of Rooftop Dash can be run. |
| `just kit` | Copies the shared game code from `games/.kit/` into each game. |
| `just measure-audio` | Measures the music and effects of each game and the menu's effects against the sound standard. |
| `just render-audio` | Writes the songs of each game (and with `--effects`, each effect) to WAV files in `out/audio/`, through the real mixer, to listen to them. |
| `just smoke` | Opens each game in Chromium and Firefox, joins by keyboard, and checks that the round starts with no error. It needs Playwright with both browsers, so `just check` does not run it. |
| `just card-games /dev/sdX` | Puts `games/` on a kiosk card that is in this computer. No new flash. |
| `just dev` | Runs the menu and the games on this computer at <http://localhost:8080/>. |
| `just vm-prepare`, `just vm-start` | Starts the image in QEMU. See "Test in a VM". |

Before the first `just flash`, copy `config/site.env.example` to
`config/site.env` and fill it in.

### Play on a keyboard

Run `just dev`, open <http://localhost:8080/> and press **J** to wake the menu. Use **A / D**
to choose a game, **J** to open it, and **Esc** to return to the menu.

| Player | Move | Top row of buttons | Bottom row of buttons | Join / main action |
| --- | --- | --- | --- | --- |
| P1 (left) | W A S D | U I O | J K L | J |
| P2 (right) | Arrow keys | Numpad 4 5 6 | Numpad 1 2 3 | Numpad 1 or Enter |

Bindings follow physical US-QWERTY positions; printed letters can differ on other layouts.
Both players can share a keyboard. A mapped key shows keyboard hints; moving
a stick or pressing a gamepad button brings back the cabinet diagrams.

## Add or change games

A game is a folder in `games/`. [docs/game-standard.md](docs/game-standard.md)
is the rule for its content. In short:

- `index.html`: the game. It must work from a local web server with no network.
- `game.json` (optional): title, players, description, genre, year, author,
  accent color, demo type.
- `cover.png` (optional): the box art on the menu shelf, portrait 3:4.
- A demo (optional): the game plays itself in attract mode, or a short
  `demo.webm` video. The menu shows it when the game has the focus.

`just check` examines each game against the standard.

The sample games stand on a shared kit: a pixel screen, input, the join
screen, a chip sound engine with music, and tools for game feel (hitstop,
coyote time, input buffers, interpolation). The one source of the kit is
`games/.kit/`. `just kit` copies it into each game, because a folder must
work alone, and `just check` fails when a copy is different. A game's songs
and effects are data in its `sound.js`.
[docs/sound-and-feel.md](docs/sound-and-feel.md) is the standard for how a
game sounds and feels, with the target levels and the kit's API.

`games/.make/` has the tools that drew the covers and recorded the video
demo; they read `panel.js` from its place in this repo.

There are four procedures to put games on the Pi. Each one makes the games
on the Pi the same as `games/`, so a game that is not in `games/` is removed.

1. **Push to the repository.** This is the usual procedure. A Pi with a
   network looks at the public repository each 15 minutes and copies the
   games of the newest commit of `main`. See "Game updates from the
   repository".

2. **USB drive.** Run `just usb FOLDER`, then put the drive in the Pi. The Pi
   copies the `arcade-games` folder of the drive and shows a message on the
   menu. A drive without an `arcade-games` folder is ignored. With no drive,
   the games stay as they are.
3. **The card, in this computer.** Run `just card-games /dev/sdX`. It changes
   only the games, in seconds.
4. **New card.** Run `just flash /dev/sdX`.

What a game gets from the kiosk:

- `navigator.getGamepads()[0]` is always Player 1 and `[1]` is Player 2. All
  gamepads have the "standard" mapping. Button 0 is the main action, the
  bottom left of the six buttons. A short press is not lost when the page
  draws slowly.
- `navigator.arcade.attract` is `true` when the menu shows the game as a demo.
- `navigator.arcade.panel` draws the map of the control panel, so a game
  shows which button to press without a name.
- The two buttons above the stick, held together for 2 seconds, close the
  game. A game must not use that chord.
- The pointer is hidden.

## Game updates from the repository

`config/games-source.env` names the public git repository and the branch.
A timer on the Pi (`arcade-git-sync.timer`) starts `arcade-git-sync` 2
minutes after the start and then each 15 minutes. The script:

1. Gets the newest commit. With no network, nothing changes.
2. Examines its games with the kiosk's own copy of the checker
   (`arcade-check-games`, the `scripts/check-games.py` of the card's flash).
   A commit with a defect changes nothing.
3. Makes `/opt/arcade/games` the same as the commit's `games/` folder, and
   the menu shows a message.

Only games come this way. The menu, the server and the OS change only with a
flash. `config/kiosk-version` is the version of the kiosk; a game that needs
a newer kiosk than the card has says so with `"requires"` in its
`game.json`, and the menu shows it greyed out with a message that the arcade
needs a new flash. [docs/game-standard.md](docs/game-standard.md), "Kiosk
version", has the rule for when the version changes.

No code of the repository runs on the Pi outside the browser: git only gets
files, and a game is a web page. To turn the updates off for a card, leave
`GAMES_REPO` empty and flash.

The repository's games win over a USB drive at the next new commit: a USB
update stays until then.

Logs: `journalctl -u arcade-git-sync`.

## The control panel

The cabinet has two panels. Each has a stick, two buttons above the stick,
and six buttons right of the stick. The buttons have no labels, so no screen
names a button: it shows a small map of the panel with the button lit.
`rootfs/opt/arcade/selector/panel.js` draws the map for the kiosk and for
the games. [docs/design-system.md](docs/design-system.md) has the rules, the
job of each position, and the chords.

## The menu and the design system

The menu is a shelf of 3D game boxes above a retro grid floor, with a screen
that shows the demo of the game that has the focus.
[docs/design-system.md](docs/design-system.md) describes the design system:
its principles, colors, type, components, motion and sounds. Its files are
in `rootfs/opt/arcade/selector/ui/` and the kiosk serves them at `/ui/`.

Menu controls: the stick chooses, the main button plays, and the two buttons
of the right column jump 5 games. After 3 minutes with no input the menu
shows the title screen again.

## The boot

From power-on to the menu, the screen shows one scene: the title screen of
the menu. The boot splash is a Plymouth theme
(`rootfs/usr/share/plymouth/themes/arcade/`) with the logo, a sun that comes
up behind the grid floor, and a loading line. The desktop behind the menu
has the same picture, and the desktop panel starts only when an admin closes
the menu. The firmware's test picture, the kernel logo and the text login
are off the screen.

`node scripts/make-splash.mjs` draws the splash pictures from the design
system's font and colors. The splash is part of the first build stage,
because it goes into the initramfs; a change to it makes `just build` run
that stage again, which takes some minutes.

The Pi 5 shows its own diagnostic screen for a moment at power-on, before it
reads the card. The image cannot change that screen.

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

1. On the menu, open the kiosk settings: hold the two buttons above the
   stick and pull the stick down for 3 seconds.
2. Select **Set player order**. Each player presses the main button in turn.
   The Pi saves the map in `/var/lib/arcade/players.json` and uses it
   immediately.
3. Open the kiosk settings again. The lines **Player 1** and **Player 2**
   show the USB port of each panel. Write those two port names into
   `config/players.json` in this repo, as in the example above, and commit.
   Each new card then has the map. Until then, the Pi keeps the map that you
   set in step 2, but a new flash loses it.

The **Gamepad Test** game shows what each player's panel sends, on a map of
the panel. It also has a sound check: one effect of each loudness class, a
reference song, and a tone for the left speaker and for the right speaker.

`config/pads.json` puts the buttons in the correct positions. The `*` entry
is for the cabinet's panels: `rename` moves the buttons that the panel's
controller reports, so that the main action is the bottom left of the six
buttons and the two above the stick are the meta pair.

A different gamepad model can get its own entry, keyed by USB id (the kiosk
settings show it). An entry can have `rename`, and a `buttons` table from
kernel codes to names:

```json
{ "0079:0011": { "buttons": { "0x120": "top", "0x121": "right", "0x122": "bottom", "0x123": "left", "0x128": "select", "0x129": "start" } } }
```

Button names: `bottom` `right` `left` `top` `l1` `r1` `l2` `r2` `select`
`start` `home` `l3` `r3`.

## Admin

- **No remote login.** The Pi has no SSH server. For admin work, connect a
  keyboard. User `pi` has no password and uses `sudo` without one.
- **Kiosk settings:** on the menu, hold the two buttons above the stick and
  pull the stick down for 3 seconds (or press F1 on a keyboard). It shows
  the address, and the USB id and port of each panel, and can restart or
  shut down the Pi. Use **Shut down the Pi** before you remove power.
- **Leave the kiosk:** connect a keyboard and press Alt+F4. The desktop
  shows, and the kiosk stays closed until the next start. Ctrl+Alt+T opens
  a terminal above the kiosk. To start the kiosk again, run
  `/opt/arcade/bin/arcade-kiosk &`.
- **Text console:** Ctrl+Alt+F2 gives a text console where `pi` is logged
  in, for when the desktop does not start. Ctrl+Alt+F7 goes back.
- **Wi-Fi:** the Pi joins the network in `config/site.env` at each start.
  A card with no Wi-Fi network in its site settings keeps the radio off.
- **Screen:** `HDMI_OUTPUT` in `config/site.env` names the HDMI port of the
  screen. The Pi keeps that port on with a fixed 1080p mode, so that sound
  and picture work when the TV starts after the Pi. Without it, the Pi
  finds a late TV's picture but not its sound.
- **Stop the kiosk at boot:** put a `#` before the line in
  `/home/pi/.config/labwc/autostart` and restart.
- **Logs:** `journalctl -u arcade-server -u 'arcade-usb-sync@*' -u arcade-git-sync`

## Test in a VM

`just vm-prepare` copies the image and adds a Debian kernel. `just vm-start`
starts it in QEMU as a generic arm64 machine. `just vm-shot FILE` saves a
screenshot and `just vm-ssh` opens a shell. The VM has test gamepads at
`/opt/arcade-test/fake-pads`.

QEMU has no Raspberry Pi 5 machine. The VM tests all the software above the
kernel: login, the desktop, Chromium, the menu, the gamepad service, and the
USB game update. The VM draws the menu at about 4 frames in a second,
because it emulates the processor and has no graphics hardware; that is not
the speed of the Pi. It does not test the Pi firmware, the Pi kernel, Wi-Fi,
HDMI sound, or the partition resize at first boot.

## Layout

| Path | Content |
| --- | --- |
| `config/base-image.env` | The official OS image and its checksum. |
| `config/players.json`, `config/pads.json` | Player order and gamepad button tables. |
| `config/kiosk-version` | The version of the kiosk, for games that need a newer one. |
| `config/games-source.env` | The public git repository that the Pi gets new games from. |
| `config/site.env` | Site settings and secrets. Not in git. |
| `docs/` | The game standard, the design system, and the sound and feel standard. |
| `games/` | The games. |
| `games/.kit/` | The one source of the shared game code, and its tests. |
| `games/.make/` | Tools that drew the covers and recorded the video demo. |
| `rootfs/` | Files that go on the Pi at the same path. |
| `rootfs/usr/share/plymouth/themes/arcade/` | The boot splash. |
| `rootfs/opt/arcade/bin/` | `arcade-server`, `arcade_pads.py`, `arcade-kiosk`, `arcade-usb-sync`, `arcade-git-sync`. |
| `rootfs/opt/arcade/selector/` | The menu page (`js/`, `menu.css`), the design system (`ui/`), the panel map (`panel.js`) and `shim.js`. |
| `scripts/` | Build, flash and VM scripts, the game checker, and the loudness meter. |
