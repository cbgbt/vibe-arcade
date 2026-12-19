# The game standard

This document tells a game author what a game folder contains and what the
kiosk does with it. `just check` examines every game in `games/` against it.

## Principles

- **A game is one folder that works alone.** All files the game uses are in
  its folder, because the kiosk works with no network and an update copies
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

`<id>` is the folder name: lower-case letters, digits and `-`. The kiosk
serves the folder from a local web server, and the game must work there
with no network.

A game can have more files. The sample games also have `game.js` (the
game), `sound.js` (its songs and effects as data) and copies of the shared
kit. See [The kit](#the-kit).

## game.json

```json
{
  "title": "Moon Volley",
  "players": "1-2",
  "description": "Low-gravity volleyball. First to 5 wins",
  "genre": "Sports",
  "year": 2026,
  "author": "Office Games",
  "accent": "#b48cff",
  "demo": "attract",
  "requires": 1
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
| `requires` | The lowest kiosk version that the game runs on. A whole number. Default: 1. See "Kiosk version". |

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
`games/.make/` has the tool that drew the covers of the sample games (see
[Picture tools](build.md#picture-tools)).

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
  gamepads have the "standard" mapping. The stick is the d-pad, buttons
  12 (up), 13 (down), 14 (left), 15 (right), and also axes 0 and 1.
  [The player order](cabinet.md#the-panels-and-the-player-order) tells how
  the kiosk gives a panel its player number.
- A short press is not lost when the page draws slowly.
- Button 0 is the main action: the bottom left of the six buttons, where
  the hand rests. Button 1 is next to it. Buttons 2 to 5 are the other four
  of the six. Buttons 8 and 9 are the two above the stick.
- `navigator.arcade.attract`: `true` in a demo, `false` in play.
- `navigator.arcade.panel`: the map of the control panel. See "Show the
  controls".
- Buttons 8 and 9 held together for 2 seconds close the game. Do not use
  that chord. A game can use each of the two alone.
- The pointer is hidden.
- The screen is 16:9. Fill the window at any size.
- For the first 5 seconds of a game, the kiosk shows a small hint in the
  top-left corner (how to go back to the menu). It is about 13% of the
  width and 6% of the height. Keep that corner free on the ready screen: no
  title, no join slot, no timer there. Scores can be there during play.
  The same corner shows a bar while a player holds the exit chord.

## Kiosk version

A card gets [new games from the network](cabinet.md#games-from-the-repository)
without a new flash, but it gets a
new kiosk (the menu, the server, the panel map, what this document says the
kiosk gives a game) only with a flash. So a new game can arrive on a card
whose kiosk is too old for it. The kiosk version prevents a broken game:

- `config/kiosk-version` is the version of the kiosk in this repository: one
  whole number. A card has the number that the repository had when the card
  was flashed. [The kiosk settings](cabinet.md#the-kiosk-settings) show it.
- Add 1 to it in the same change that gives a game something new to rely on:
  a new part of `navigator.arcade`, a new field of `game.json` that the menu
  must understand, a change in what the kiosk does with gamepads or sound.
  A change that no game can see (the look of the menu, a defect fix) does
  not change the number.
- A game that relies on that new thing says so: `"requires": N` in its
  `game.json`, with N the kiosk version that first has it.
- A card with a lower version still copies the game and shows it on the
  menu, greyed out, with a message that the arcade needs a new flash. It
  does not start the game.

`just check` fails a game that requires a version higher than
`config/kiosk-version`.

Version history:

| Version | What a game can rely on from this version |
| --- | --- |
| 1 | All that this document describes. |

## Show the controls

The buttons of the cabinet have no labels. A game must not write "A", "B",
"Start" or other button names. It shows the panel map with the button lit,
and the action as a word. The kiosk draws the map; the game says which
button index it reads.

On a canvas (the map is 25 x 14 pixels at scale 1):

```js
const panel = navigator.arcade.panel;
panel.draw(ctx, x, y, { buttons: [0], player: 1 });   // then draw the word "JUMP"
panel.draw(ctx, x, y, { stick: 'lr', player: 2 });    // the stick, left and right
```

In a page made of elements:

```html
<arcade-panel buttons="0" player="1"></arcade-panel> Jump
```

- `player` is 1 to 4 and sets the lit color. Player 1 is blue and Player 2 is
  yellow, as the panels of the cabinet are. Use the same colors for the
  players in the game: `panel.colorOf(player)`.
- Leave `player` out when the instruction is for all players.
- Show the controls on the ready screen, before play starts.
- Only button 0 joins or starts a game. Buttons 8 and 9 are for the kiosk's
  exit chord, and the cabinet has no Start button.
- The sample games use `Kit.control(ctx, x, y, { buttons, stick, player, text })`
  from the kit, which draws the map and the word in one call. When playing on
  a keyboard it shows the [matching keys](feel.md#input) when they fit.

[The panel map](design-system.md#the-panel-map) has all the rules of the
map and the options of `panel.draw`.

## Sound and feel

A game makes its own sound. The kiosk only makes a demo silent. Two
documents keep all games equally loud and alike to play:

- [Sound](sound.md) gives the target level of music and of each level class
  of effect, and the rules for the cabinet's small speakers.
  `just measure-audio` measures a game that uses the kit, and
  `just render-audio` writes its songs to WAV files to listen to.
- [Feel](feel.md) gives the windows of hitstop, coyote time and input
  buffers, and the limits of shake and flash.

## The kit

The kit is the shared code of the sample games. A game does not have to use
it, but the kit does the common work: the pixel screen, input, the join
screen, the panel map with a word, a chip sound engine with music, and the
feel tools.

- The one source of the kit is `games/.kit/`. Change the kit there only.
- `just kit` (`scripts/sync-kit.sh`) copies the kit into each game that has
  kit files, because a game folder must work alone.
- `just check` fails when a copy is different from the source, when
  `index.html` does not load the files in order, or when a test of the kit
  or of a game fails.
- [The sound part of the kit](sound.md#the-sound-part-of-the-kit) has the
  order of the files and the rule for the names in `sound.js`.
- [The feel part of the kit](feel.md#the-feel-part-of-the-kit) has the
  other kit files and the place of a game's tests.

To start a new game, copy the folder of a sample game.

## What a game must not do

- Name a button with a letter or a word.
- Use the network. All scripts, fonts, pictures and sounds are in the folder.
- Keep data that it cannot lose. The kiosk can replace the folder.
- Open windows, or go to a page outside its folder.
