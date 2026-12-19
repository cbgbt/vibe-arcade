# Vibe Arcade

Vibe Arcade is the game kiosk of the office arcade cabinet. This repository
builds the SD card for the cabinet's Raspberry Pi 5, tests the card in a VM,
and flashes it. The Pi starts in a full-screen game menu that the cabinet's
two control panels operate. No keyboard or mouse is necessary.

## Principles

- **The card is built, not set up by hand.** One command makes the image and
  one command writes the card, so a card that fails is replaced in minutes.
- **The kiosk works with no network.** All software is in the image. With a
  network, the Pi also gets new games from this repository. The Pi has no
  SSH server: an admin uses a keyboard at the cabinet.
- **A game is a folder.** A folder with an `index.html` is a game. There is
  no shared list to edit, and a folder must work alone.
- **Show the button, do not name it.** The cabinet's buttons have no labels,
  so each screen shows a map of the panel with the button lit.
- **Levels are measured.** Each game's music and effects have a target
  loudness, and a meter fails a sound that is outside it.
- **Secrets stay out of git and out of the image.** The Wi-Fi password is
  in `config/site.env` and goes on the card when the card is written.

## Quick start

Tools: `just`, `node`, `python3`, and `qemu-user-static-aarch64` for the
build. [Tools](docs/build.md#tools) has the full list.

To try the menu and the games on a computer:

1. Run `just dev`.
2. Open <http://localhost:8080/> in a browser.
3. Press **J** to wake the menu. Use **A / D** to choose a game, **J** to play,
   and **Esc** to return. See the [two-player keyboard layout](docs/feel.md#input).

To build and flash a card:

1. Copy `config/site.env.example` to `config/site.env` and fill it in.
2. Run `just check`. It examines the games and tests the kit.
3. Run `just build`. It makes `out/gamepi.img`. The first build takes some
   minutes, and later builds take seconds.
4. Put the card in a card reader.
5. Run `just flash /dev/sdX` with the device name of the card. The command
   erases the card.
6. Put the card in the Pi and connect power.

To test the image without a Pi, start it in a VM
([Test in a VM](docs/build.md#test-in-a-vm)). The VM tests the software
above the kernel, not the Pi hardware.

`just` with no command lists all commands.
[Build, test and flash a card](docs/build.md) describes each one.

## Add a game

1. Make a folder in `games/` with an `index.html`. To start from the kit,
   copy the folder of a sample game.
2. Add a `game.json`, a `cover.png` and a demo, if you want them. All three
   are optional.
3. Run `just check`. It examines the folder against
   [the game standard](docs/game-standard.md).
4. Push the commit to `main`. A Pi with a network gets the game in 15
   minutes or less.

A Pi with no network gets games from a USB drive
([Games on a card](docs/cabinet.md#games-on-a-card)).

## Documents

| Document | The question it answers |
| --- | --- |
| [Build, test and flash a card](docs/build.md) | How do I make a card, and what does each command and each folder do? |
| [Run a cabinet](docs/cabinet.md) | How do I set up, look after and update a cabinet? |
| [The game standard](docs/game-standard.md) | What must a game folder contain, and what does the kiosk give a game? |
| [Sound](docs/sound.md) | How loud is a game, and how do I write its songs and effects? |
| [Feel](docs/feel.md) | How does a game react to input, and which kit tools give that? |
| [The kiosk design system](docs/design-system.md) | How do the menu and the panel map look, move and sound? |

To build or change the kiosk, read the first two. To make a game, read the
game standard, then Sound and Feel. To change a screen of the kiosk, read
the design system.
