# Run a cabinet

This document tells the person who looks after a cabinet what the card does
in the Pi and how to change it. It gives the site settings, the start of the
Pi, admin work at the cabinet, and the player order. It also gives the
procedures that put games on a card, and the logs.
[Build, test and flash a card](build.md) tells how to make the card.

## Principles

- **The kiosk works with no network.** All software is in the image. With a
  network, the Pi also gets new games from the repository.
- **Admin is at the cabinet.** The Pi has no SSH server, because the kiosk
  is on shared networks. An admin connects a keyboard.
- **A USB port is a player.** The player number of a panel comes from the
  USB port that the panel is in, and that map is one file in this
  repository. It does not depend on which panel a person presses first.
- **`games/` is the one source of the games.** Each procedure that puts
  games on a card makes the games on the card the same as one `games/`
  folder. So a card never has a mix of two sources.
- **Only games come from the network.** The menu, the server and the OS
  change only with a flash. No code of the repository runs on the Pi
  outside the browser.
- **Secrets stay out of git and out of the image.** The Wi-Fi password is in
  `config/site.env` and goes on the card when the card is written.

## Site settings

`config/site.env` has the settings of one site. `just flash` writes them to
the card. The file is not in git. `config/site.env.example` is its pattern.

| Setting | Meaning | Default |
| --- | --- | --- |
| `ARCADE_HOSTNAME` | The name of the Pi on the network. | `gamepi` |
| `WIFI_SSID`, `WIFI_PASSWORD` | The Wi-Fi network. With an empty `WIFI_SSID`, the Pi uses Ethernet only. | Empty |
| `WIFI_COUNTRY` | The country of the Wi-Fi radio. | `US` |
| `HDMI_OUTPUT` | The HDMI port of the screen: `HDMI-A-1` is the port next to the USB-C power connector, `HDMI-A-2` is the other one. | Empty |
| `HDMI_MODE` | The mode of that port. | `1920x1080@60` |
| `TIMEZONE` | The time zone. | `UTC` |
| `KEYBOARD_LAYOUT` | The layout of the admin keyboard. | `us` |

The default is the value that the card gets when the line is absent. The
pattern file sets `HDMI_OUTPUT=HDMI-A-1`. `gamepi` is the network name of
the Pi and the name of the image file. It is not the name of the product.

**Wi-Fi.** The Pi joins the network of the site settings at each start. A
card with no Wi-Fi network in its site settings keeps the radio off.

**Screen.** The Pi keeps the port of `HDMI_OUTPUT` on with the fixed mode of
`HDMI_MODE`. So sound and picture work when the TV starts after the Pi.
With an empty `HDMI_OUTPUT`, the Pi finds the screen by itself. It then
finds the picture of a late TV, but not its sound. Name only the port that
the screen is in: a forced port with no screen is a second screen that no
person sees.

## What the card does at start

1. The Pi 5 shows its own diagnostic screen for a moment, before it reads
   the card. The image cannot change that screen.
2. The boot splash shows. The firmware's test picture, the kernel logo and
   the text login are off the screen.
3. The kiosk server starts. It serves the menu and the games, and it reads
   the gamepads.
4. The desktop starts with the same picture as the splash, and then the
   menu opens full screen in Chromium.

With Wi-Fi in the site settings, the Pi also joins the network. Two minutes
after the start, it looks for new games in the repository for the first
time.

From power-on to the menu, the screen thus shows one scene: the title screen
of the menu. [The design system](design-system.md#the-menu) describes the
scene. The desktop panel starts only when an admin closes the menu.

## Admin at the cabinet

The Pi has no remote login. For admin work that the kiosk settings cannot
do, connect a keyboard. User `pi` has no password and uses `sudo` without
one.

### The kiosk settings

The kiosk settings are a panel on the menu. To open it, hold the two buttons
above the stick and pull the stick down for 3 seconds. On a keyboard, press
F1.

The panel shows the name and the address of the Pi, the image and the kiosk
version. For each panel, it shows the gamepad model (its USB id) and the USB
port.

| Choice | Result |
| --- | --- |
| **Set player order** | Starts the procedure in [Measure the player order](#measure-the-player-order). |
| **Restart the menu** | Loads the menu again. |
| **Restart the Pi** | Restarts the Pi. |
| **Shut down the Pi** | Stops the Pi. |
| **Close** | Closes the panel. |

To close the panel without a choice, hold the two buttons above the stick
for 2 seconds.

### Remove power

1. Open the kiosk settings.
2. Select **Shut down the Pi**.
3. Wait until the green light of the Pi stops.
4. Remove power.

### Keyboard keys

| Key | Result |
| --- | --- |
| F1 | Opens the kiosk settings (on the menu). |
| Alt+F4 | Closes the kiosk. The desktop shows, and the kiosk stays closed until the next start. |
| Ctrl+Alt+T | Opens a terminal above the kiosk. |
| Ctrl+Alt+F2 | Shows a text console where `pi` is logged in, for when the desktop does not start. |
| Ctrl+Alt+F7 | Goes back to the desktop. |

To start the kiosk again after Alt+F4, run `/opt/arcade/bin/arcade-kiosk &`
in a terminal.

To stop the kiosk at boot:

1. Open `/home/pi/.config/labwc/autostart` in an editor.
2. Put a `#` before the line that starts the kiosk.
3. Restart the Pi.

## The panels and the player order

The cabinet has two panels. Each has a stick, two buttons above the stick,
and six buttons right of the stick.
[The panel map](design-system.md#the-panel-map) shows the positions and
tells what each one does.

The kiosk server reads the gamepads (`arcade_pads.py`) and gives each USB
port a player number. `shim.js` gives that order to the games. The map is
`config/players.json`:

```json
{ "ports": { "platform-xhci-hcd.0-usb-0:1": 1, "platform-xhci-hcd.1-usb-0:1": 2 } }
```

A port that is not in the map gets the lowest free number, in sorted port
order. Thus the order is stable also with an empty map. But which physical
port is Player 1 is not known until it is measured on the Pi.

### Measure the player order

Do this procedure one time for a cabinet.

1. On the menu, open the kiosk settings.
2. Select **Set player order**.
3. Each player presses the main button in turn. The Pi saves the map in
   `/var/lib/arcade/players.json` and uses it immediately.
4. Open the kiosk settings again. The lines **Player 1** and **Player 2**
   show the USB port of each panel.
5. Write those two port names into `config/players.json` in this
   repository, as in the example above.
6. Commit the file. Each new card then has the map.

Until step 6 is done, the Pi keeps the map of step 3, but a new flash loses
it.

### Gamepad Test

The **Gamepad Test** game shows what each player's panel sends, on a map of
the panel. It also has a sound check: one effect of each level class, a
reference song, and a tone for the left speaker and for the right speaker.

### Button positions

`config/pads.json` puts the buttons in the correct positions. The `*` entry
is for the cabinet's panels. Its `rename` moves the buttons that the panel's
controller reports. Then the main button is the bottom left of the six, and
the two above the stick are the meta pair.

A different gamepad model can get its own entry, keyed by USB id (the kiosk
settings show it). An entry can have `rename`, and a `buttons` table from
kernel codes to names:

```json
{ "0079:0011": { "buttons": { "0x120": "top", "0x121": "right", "0x122": "bottom", "0x123": "left", "0x128": "select", "0x129": "start" } } }
```

The names in this file are those of the standard gamepad layout: `bottom`
`right` `left` `top` `l1` `r1` `l2` `r2` `select` `start` `home` `l3` `r3`.

## Games on a card

There are four procedures to put games on a card. Each one makes the games
on the card the same as `games/`, so a game that is not in `games/` is
removed.

| Procedure | Use it when | Time |
| --- | --- | --- |
| [Push to the repository](#games-from-the-repository) | The Pi has a network. This is the usual procedure. | 15 minutes or less after the push |
| [A USB drive](#games-from-a-usb-drive) | The Pi has no network. | Seconds |
| [The card in a computer](#games-on-the-card-in-a-computer) | The card is out of the Pi. | Seconds |
| [A new flash](build.md#build-and-flash-a-card) | The kiosk also changed. | Minutes |

### Games from the repository

`config/games-source.env` names the public git repository and the branch.
A timer on the Pi (`arcade-git-sync.timer`) starts `arcade-git-sync` 2
minutes after the start and then each 15 minutes. The script does these
steps:

1. It gets the newest commit of the branch. With no network, nothing
   changes.
2. It examines the games of the commit with the kiosk's own copy of the
   checker (`arcade-check-games`, the `scripts/check-games.py` of the card's
   flash). A commit with a defect changes nothing.
3. It makes `/opt/arcade/games` the same as the commit's `games/` folder,
   and the menu shows a message.

Rules:

- Only games come this way. The menu, the server and the OS change only
  with a flash.
- No code of the repository runs on the Pi outside the browser: git only
  gets files, and a game is a web page.
- The repository's games win over a USB drive at the next new commit. A USB
  update stays until then.
- To turn the updates off for a card, leave `GAMES_REPO` empty in
  `config/games-source.env` and flash.

So, to publish a game: run `just check`, then push the commit to the branch.

### Games from a USB drive

1. Put a USB drive in the computer.
2. Run `just usb FOLDER`, where `FOLDER` is the place of the mounted drive.
3. Unmount the drive.
4. Put the drive in the Pi. The Pi copies the `arcade-games` folder of the
   drive and shows a message on the menu.
5. Remove the drive.

A drive without an `arcade-games` folder is ignored. With no drive, the
games stay as they are.

### Games on the card in a computer

1. Put the card in a card reader.
2. Run `just card-games /dev/sdX` with the device name of the card.

The command changes only the games. The card must have the kiosk image
already.

## A greyed-out game

The menu shows a game greyed out when the game needs a newer kiosk than the
card has. The game does not start, and a message tells that the arcade needs
a new flash. To correct this, flash the card again.
[Kiosk version](game-standard.md#kiosk-version) tells how a game states the
version that it needs, and when `config/kiosk-version` changes.

## Logs

Connect a keyboard and open a terminal (Ctrl+Alt+T).

| Log | Command |
| --- | --- |
| The kiosk server, the USB update and the repository update | `journalctl -u arcade-server -u 'arcade-usb-sync@*' -u arcade-git-sync` |
| The repository update only | `journalctl -u arcade-git-sync` |
