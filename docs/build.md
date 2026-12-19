# Build, test and flash a card

This document tells a developer how to make the card of the cabinet from
this repository. It gives the tools, each `just` command, the build stages,
the tests, the boot splash, and the layout of the repository.
[Run a cabinet](cabinet.md) tells what the card does in the Pi.

## Principles

- **The card is built, not set up by hand.** One command makes the image and
  one command writes the card. So a card that fails is replaced in minutes,
  and two cards from one commit are the same.
- **The slow work is done one time.** The build has a slow stage that the
  scripts keep and a fast stage that runs each time. So a change to the
  kiosk or to a game is in a new image in seconds.
- **The image has no secrets.** `just flash` adds the site settings to the
  card after it writes the image. So the image file is safe to copy.
- **A check that needs no browser is in `just check`.** The tools that need
  Playwright are separate commands, so `just check` runs on any computer
  that has the basic tools.
- **The VM tests the software, not the Pi.** QEMU has no Raspberry Pi 5
  machine, so the VM has the same files as the card on a generic arm64
  machine.

## Tools

| Tool | Use |
| --- | --- |
| `just` | Runs the commands. |
| `qemu-user-static-aarch64` | The build: it runs the arm64 programs of the image. |
| `qemu-system-aarch64-core` | The VM test. |
| `node` (20 or later), `python3` | The checks and the tools. |
| Playwright with Chromium | The loudness meter and the tools that draw pictures. `just smoke` also needs Firefox. |
| ffmpeg with the `ebur128` filter | Only for `just measure-audio --cross-check`. |

The scripts use `sudo` to mount images and to write the card.

Playwright is not a dependency of the repository. The meter, the renderer
and the smoke test look for it in the folder that `PLAYWRIGHT_FROM` names,
then where Node finds it. Each tool says what to install when Playwright is
absent. The tools that draw pictures use a different variable (see
[Picture tools](#picture-tools)).

## Commands

| Command | Result |
| --- | --- |
| `just build` | Makes `out/gamepi.img`. The first build downloads the OS and installs packages (some minutes). Later builds take seconds. |
| `just flash /dev/sdX` | Builds, erases the card, writes the image, reads the card back, and adds the site settings. |
| `just card-games /dev/sdX` | Puts `games/` on a kiosk card that is in this computer. No new flash. |
| `just usb /run/media/$USER/DRIVE` | Puts `games/` on a USB drive as `arcade-games/`. |
| `just check` | Examines the games against the standard, tests the kit and the games, and examines all scripts for syntax errors. |
| `just check-slow` | Runs the slow tests of the games (about 50 s): for example, that each course of Rooftop Dash can be run. |
| `just smoke` | Opens each game in Chromium and Firefox, joins by keyboard, and makes sure that the round starts with no error. |
| `just kit` | Copies the kit from `games/.kit/` into each game. |
| `just measure-audio` | Measures the music and effects of each game and the menu's effects against the sound standard. |
| `just render-audio` | Writes the songs of each game (and with `--effects`, each effect) to WAV files in `out/audio/`, through the real mixer. |
| `just dev` | Runs the menu and the games on this computer at <http://localhost:8080/>. |
| `just vm-prepare` | Builds, then makes the VM from the image. |
| `just vm-start`, `just vm-stop` | Starts and stops the VM. |
| `just vm-shot FILE` | Saves a screenshot of the VM. |
| `just vm-ssh [COMMAND]` | Runs a command in the VM, or opens a shell. |

`just` with no command lists the commands.
[Sound](sound.md#how-to-measure-and-listen) describes the meter and the
renderer. [Run a cabinet](cabinet.md#games-on-a-card) tells when to use
`just usb` and `just card-games`.

## Build and flash a card

1. Copy `config/site.env.example` to `config/site.env`.
2. Fill in `config/site.env`. [Site settings](cabinet.md#site-settings) has
   the meaning of each line.
3. Put the card in a card reader.
4. Find the device name of the card: `lsblk -o NAME,SIZE,RM,TRAN,MODEL`.
5. Run `just flash /dev/sdX` with that device name.
6. When the script asks, type `yes`.
7. Put the card in the Pi and connect power.

CAUTION: Give `just flash` the device of the card only. The command erases
all data on the device.

`scripts/flash.sh` refuses a device that is not removable, that has mounted
partitions, or that is larger than 300 GB. After it writes the image, it
reads the card back and compares the checksum. A card that does not match
is a defective card or a defective reader.

## The build stages

| Stage | Script | Result | Time |
| --- | --- | --- | --- |
| Download | `scripts/fetch-base.sh` | The official OS image of `config/base-image.env`, with a correct checksum, in `.cache/`. | One time |
| Base stage | `scripts/build-base.sh` | `out/base.img`: the OS, the packages, the OS settings and the boot splash. | Some minutes |
| Image stage | `scripts/build-image.sh` | `out/gamepi.img`: the base stage and the files of this repository. | Seconds |

The base stage installs arm64 packages through `qemu-user`, which is slow.
The scripts keep its result. The base stage runs again only when one of
these changes:

- `config/base-image.env`
- `scripts/base-setup.sh` or `scripts/build-base.sh`
- the boot splash (`rootfs/usr/share/plymouth/` and `rootfs/etc/plymouth/`)

The boot splash is in the base stage because it goes into the initramfs,
and only the base stage makes the initramfs.

The image stage copies `rootfs/`, the games, `config/players.json`,
`config/pads.json`, `config/kiosk-version` and `config/games-source.env`
into the image. It also copies `scripts/check-games.py` into the image as
`arcade-check-games`. It does not copy `config/site.env`.

## Checks

`just check` does these, and stops at the first failure:

1. It examines each game against [the game standard](game-standard.md)
   (`scripts/check-games.py`).
2. It examines each JavaScript file of the kit, the games and the menu for
   syntax errors.
3. It runs the tests of the kit (`games/.kit/tests/`) and of each game
   (`games/<game>/tests/*.test.mjs`).
4. It examines each shell script and each Python program for syntax errors.

The tests of the kit compare the numbers in [Sound](sound.md#the-standard)
and [Feel](feel.md#the-standard) with the numbers in the kit.

`just smoke` needs Playwright with Chromium and Firefox, so `just check`
does not run it.

## Try the games on a computer

`just dev` runs the kiosk server with the menu and the games of this
repository at <http://localhost:8080/>. No image is necessary.

| Key | In the menu |
| --- | --- |
| A / D or left / right arrows | Choose a game. |
| J, Numpad 1, Enter or Space | Play, select. |
| Esc | Return from a game. |
| Backspace | Back. |
| Page Up, Page Down | Jump 5 games. |
| F1 | Open the kiosk settings. |

[Feel](feel.md#input) has the keys of the sample games.

## Test in a VM

1. Run `just vm-prepare`. It copies the image and adds a Debian kernel.
2. Run `just vm-start`. It starts the image in QEMU as a generic arm64
   machine. The start takes some minutes.
3. Run `just vm-shot out/vm/screen.png` to save a screenshot.
4. Run `just vm-ssh` to open a shell in the VM.
5. Run `just vm-stop` to stop the VM.

The VM has test gamepads at `/opt/arcade-test/fake-pads`. Only the VM has an
SSH server. The card has none.

`scripts/vm.sh usb IMAGE` connects an image file to the VM as a USB drive,
and `scripts/vm.sh usb-remove` removes it.

| The VM tests | The VM does not test |
| --- | --- |
| Login, the desktop, Chromium | The Pi firmware |
| The menu | The Pi kernel |
| The gamepad service | Wi-Fi |
| The USB game update | HDMI sound |
| | The partition resize at first boot |

The VM draws the menu at about 4 frames in a second, because it emulates the
processor and has no graphics hardware. That is not the speed of the Pi.

## The boot splash

The boot splash is a Plymouth theme in
`rootfs/usr/share/plymouth/themes/arcade/`.
[The design system](design-system.md#the-menu) describes the scene.

`node scripts/make-splash.mjs` draws the pictures of the splash from the
font and the colors of the design system. It also draws `wallpaper.png`,
the picture of the desktop behind the menu. Draw the pictures again after a
change to the logo, the colors or the floor.

A change to the splash makes `just build` run the base stage again, which
takes some minutes.

## Picture tools

| Tool | Result |
| --- | --- |
| `node scripts/make-splash.mjs` | The pictures of the boot splash. |
| `node games/.make/make-covers.mjs` | The cover of each sample game. |
| `node games/.make/make-demo.mjs` | The video demo of Paint Panic. |

These tools need Playwright with Chromium. If Node cannot find Playwright,
set `PLAYWRIGHT` to the folder that the comment at the top of the tool
names. The tools in `games/.make/` read `panel.js` from its place in this
repository.

## Layout

| Path | Content |
| --- | --- |
| `config/base-image.env` | The official OS image and its checksum. |
| `config/players.json`, `config/pads.json` | Player order and gamepad button tables. |
| `config/kiosk-version` | The version of the kiosk, for games that need a newer one. |
| `config/games-source.env` | The public git repository that the Pi gets new games from. |
| `config/site.env` | Site settings and secrets. Not in git. |
| `config/site.env.example` | The pattern for `config/site.env`. |
| `docs/` | The documents. The [README](../README.md#documents) has the list. |
| `games/` | The games. |
| `games/.kit/` | The one source of the kit, and its tests. |
| `games/.make/` | Tools that drew the covers and recorded the video demo. |
| `rootfs/` | Files that go on the Pi at the same path. |
| `rootfs/usr/share/plymouth/themes/arcade/` | The boot splash. |
| `rootfs/opt/arcade/bin/` | `arcade-server`, `arcade_pads.py`, `arcade-kiosk`, `arcade-usb-sync`, `arcade-git-sync`. |
| `rootfs/opt/arcade/selector/` | The menu page (`js/`, `menu.css`), the design system (`ui/`), the panel map (`panel.js`) and `shim.js`. |
| `scripts/` | Build, flash and VM scripts, the game checker, and the loudness meter. |
| `out/`, `.cache/` | Build results and the downloaded OS image. Not in git. |
