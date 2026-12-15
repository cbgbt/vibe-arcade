# The game standard

This document tells a game author what a game folder contains and what the
kiosk does with it. `just check` examines every game in `games/` against it.

## Principles

- **A game is one folder that works alone.** All files the game uses are in
  its folder, because the kiosk has no network and a USB update copies
  folders.
- **The menu shows what the folder supplies and makes the rest.** A game with
  only an `index.html` gets a made cover, so a new game is on the menu before
  its art is ready.
- **The kiosk keeps the rules, not the game.** The kiosk stops input and sound
  in a demo and closes a game on the exit chord, so a game cannot get these
  wrong.

## The folder

```
games/<id>/
  index.html    required   the game
  game.json     optional   the text on the menu
  cover.png     optional   the box art
  demo.webm     optional   a video demo
```

`<id>` is the folder name: lower-case letters, digits and `-`.

## game.json

```json
{
  "title": "Star Catcher",
  "players": "1-2",
  "description": "Catch stars, not rocks",
  "genre": "Arcade",
  "year": 2026,
  "author": "Office Games",
  "accent": "#ffcf3f",
  "demo": "attract"
}
```

| Field | Rule |
| --- | --- |
| `title` | The name on the menu. 24 characters or less. Default: the folder name. |
| `players` | `"1"`, `"2"`, `"1-2"`, `"1-4"`. |
| `description` | One line. 60 characters or less. |
| `genre`, `year`, `author` | Short facts for the game's information panel. |
| `accent` | One color, `#rrggbb`. The menu uses it for the light around the game. |
| `cover` | File name of the cover, if it is not `cover.png`, `cover.webp`, `cover.jpg` or `cover.svg`. |
| `demo` | `"attract"`, or the file name of a video. See "Demo". |

## Cover

The cover is the front of the game's box on the menu shelf.

- File: `cover.png`, `cover.webp`, `cover.jpg` or `cover.svg`.
- Shape: portrait, 3:4. Recommended size: 600 x 800 pixels.
- Size: 1 MB or less.
- Put the game's name in the art. Keep important parts 5% away from each
  edge, because the box has round corners and a light edge.
- Pixel art: draw it small (for example 150 x 200) and scale it by a whole
  number without smoothing.

A game with no cover gets a made cover with its title and `accent` color.

## Demo

When a game has the focus on the menu for a short time, the menu shows its
demo on the menu's screen. A game supplies one of two types.

### Attract mode (`"demo": "attract"`)

The menu loads the game as `index.html?attract=1` in a small frame. The game
then plays itself, as an arcade cabinet does when no one plays.

- `navigator.arcade.attract` is `true`. Read it when the page starts.
- The game shows play immediately: no title screen that waits for a button.
- The game moves its players itself and loops for as long as it is open.
- The kiosk gives the game no gamepads and makes it silent. The game does
  not have to do these.
- The frame is small. Draw to the size of the window, not to a fixed size.
- Keep the processor load low: the menu draws at the same time.

### Video (`demo.webm`)

- File: `demo.webm` (VP9 or VP8) or `demo.mp4`, or the name in `demo`.
- 16:9, 640 x 360 pixels, 10 to 20 seconds, 8 MB or less.
- The menu plays it silent and in a loop. Make the last frame go well into
  the first.

A game with no demo shows its cover.

## What the kiosk gives a game

- `navigator.getGamepads()[0]` is always Player 1 and `[1]` is Player 2. All
  gamepads have the "standard" mapping: A is button 0, B 1, X 2, Y 3,
  Select 8, Start 9, d-pad 12 (up), 13 (down), 14 (left), 15 (right).
- `navigator.arcade.attract`: `true` in a demo, `false` in play.
- Start + Select held for 2 seconds closes the game. Do not use that chord.
- The pointer is hidden.
- The screen is 16:9. Fill the window at any size.

## What a game must not do

- Use the network. All scripts, fonts, pictures and sounds are in the folder.
- Keep data that it cannot lose. The kiosk can replace the folder.
- Open windows, or go to a page outside its folder.
