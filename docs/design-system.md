# The kiosk design system

This document tells how Vibe Arcade, the kiosk of the office arcade cabinet,
looks, moves and sounds, and which files give those qualities to a page. It
also has the rules of the panel map and a description of the menu. The
files are in `rootfs/opt/arcade/selector/ui/` and the kiosk serves them at
`/ui/`. A game can use them too:
`<link rel="stylesheet" href="/ui/arcade.css">`.

## Principles

- **3D, but retro.** The look is an arcade of the late 1980s: neon on a dark
  sky, a floor of lines that goes to the horizon, pixel letters, a picture
  tube. Depth is real perspective, not a drawn effect, so things that move
  have weight.
- **A TV across the room.** A player stands 2 to 4 meters away. Text is
  large, the focus is the brightest thing on the screen, and no decoration
  is above text.
- **The game with the focus sets the color.** Each game has an accent color.
  The light, the title shadow and the highlights use the accent of the game
  with the focus, so the menu changes as the player moves.
- **Motion tells what happened.** Each motion answers an input: the shelf
  moves, a box comes forward, a game comes on as a tube does. Nothing moves
  only to decorate, except the floor and the stars.
- **Cheap to draw.** Motion changes `transform` and `opacity` only. The Pi
  draws these on its graphics processor. While a game runs, the menu is not
  drawn and its motion stops.
- **Tokens, not literal values.** A page uses the names in `tokens.css`. To
  change the look of the kiosk, change a token.

## Files

| File | Content |
| --- | --- |
| `ui/arcade.css` | One link that loads the three style files below. |
| `ui/tokens.css` | The values: colors, type, space, shape, motion. |
| `ui/fonts.css`, `ui/fonts/` | The two fonts and their license files. |
| `ui/components.css` | The parts: title, logo, chip, hint, panel, button, banner, blink, tube lines. |
| `panel.js` (one folder up) | The map of the control panel, for the kiosk and the games. |
| `ui/sound.js` | The sound effects. |

The menu's own layout is in `selector/menu.css` and its code in
`selector/js/`. Those files are not part of the design system.

## Tokens

### Size

One `rem` is 20 pixels on a 1080p screen and changes with the screen size.
A 16:9 screen is always 96 x 54 rem. Give all sizes in rem.

### Color

| Token | Use |
| --- | --- |
| `--c-void`, `--c-night` | The page and the sky. |
| `--c-panel`, `--c-panel-hi`, `--c-line` | Panels and their borders. |
| `--c-text`, `--c-dim` | Text, and text that is less important. |
| `--c-pink`, `--c-cyan`, `--c-yellow`, `--c-orange`, `--c-purple`, `--c-green` | The neon colors. |
| `--c-danger` | An action that stops or restarts the Pi. |
| `--accent` | The color of the thing with the focus. The menu sets it to the game's `accent`. |

### Type

| Token | Font | Use |
| --- | --- | --- |
| `--font-display` | Press Start 2P | Names, chips, labels. Upper case. Short text only. |
| `--font-body` | Chakra Petch | All other text. Weights 500 and 700. |

Sizes: `--t-xs` 0.8, `--t-sm` 1, `--t-md` 1.3 (body text), `--t-lg` 1.7,
`--t-xl` 2.4, `--t-hero` 5.6 rem. Body text is not smaller than `--t-sm`.

### Space and shape

`--s-1` to `--s-5` are 0.25, 0.5, 1, 1.5 and 2.5 rem. `--s-edge` (3.5 rem)
is the distance from the screen edge to content. Corners are small:
`--r-sm`, `--r-md`. Borders are `--border` thick.

### Motion

| Token | Value | Use |
| --- | --- | --- |
| `--m-fast` | 120 ms | A small change of state. |
| `--m-med` | 260 ms | A part comes in or goes out. |
| `--m-slow` | 520 ms | The scene changes. |
| `--ease-out` | | A thing that arrives. |
| `--ease-in` | | A thing that leaves. |
| `--ease-overshoot` | | A thing that arrives and goes a little too far. |

## Components

| Class | What it is |
| --- | --- |
| `ui-page` | On `<body>`: the page colors and the body font. |
| `ui-title` | A name in the display font with a hard shadow. |
| `ui-logo` | The large chrome letters of the kiosk name, VIBE ARCADE. |
| `ui-label` | A short upper-case label in the display font. |
| `ui-chip` | A fact in a small box. `is-lit` gives it the accent color. |
| `ui-hint` | A panel map and one word for what it does. `is-big` for the Play prompt. |
| `ui-hints` | A row of hints. |
| `arcade-panel.is-pressing` | The map moves down and up: the button the player presses next. |
| `ui-panel` | A box for content above the page. |
| `ui-button` | One choice in a list. `is-focus` is the choice that the main button selects. `is-danger` for an action that stops the Pi. |
| `ui-banner` | A short message. On the menu it is at the top center. `is-small` is the form in a game: a small chip in the top-left corner, the one place that no game's ready screen uses. |
| `ui-notice` | A boxed message in place of an action that is not possible, for example a game that needs a newer kiosk. `is-no` moves it one time when the player tries. |
| `ui-blink` | Text that goes on and off. |
| `ui-crt` | The lines and dark corners of a picture tube, above the page. |

Rules:

- Exactly one thing has the focus. It has the accent border and a light.
- Help text is a `ui-hint`: the panel map, then one word for what it does.
- A panel has one title, facts, then choices. The safe choice has the focus
  when the panel opens.

## The panel map

The buttons of the cabinet have no labels, and there is no Start or Select
button. So no screen names a button with a letter or a word. A screen shows
the **panel map**: a small picture of one player's panel with the button to
press lit.

```
 (8)(9)        (2)(3)(4)      8, 9: the two buttons above the stick
 stick         (0)(1)(5)      0 to 5: the six buttons right of the stick
```

The numbers are the button indexes that a page reads in
`navigator.getGamepads()`. The middle column of the six is a little higher,
as on the cabinet.

### Rules

- **Show the map, do not name the button.** Write the action as a word and
  the button as a map: map, then "Play". Never "Press A".
- **The whole panel, always.** The map shows the stick, the two top buttons
  and the six, and only the lit part changes. A person learns one shape.
- **Position is the only signal.** The buttons of one panel all have the same
  color, so the map does not use color to tell one button from another.
- **The lit color is the player.** Player 1's panel is blue and Player 2's is
  yellow. A map for one player is lit in that player's color. A map for all
  players is lit white.
- **One map for each action.** A chord is one map with all its buttons lit.
  Two actions are two maps.
- **Size.** In a line of text the map is two times as high as the capital
  letters. On a pixel screen it is 25 x 14 pixels, or a whole multiple.

### What each position does

| Position | Index | Kiosk screens | Games |
| --- | --- | --- | --- |
| Bottom left of the six | 0 | Do it: play, select, join | The main action |
| Bottom middle | 1 | Back | The second action |
| Top left, top middle | 2, 3 | Not used | More actions |
| Right column, top and bottom | 4, 5 | Jump 5 games back, forward | More actions |
| The two above the stick | 8, 9 | The meta pair | Free, one at a time |
| Stick | | Move the focus | Move |

The main action is where the first finger of the right hand rests.
`config/pads.json` moves the buttons that the cabinet's controller reports to
these positions (see [Button positions](cabinet.md#button-positions)).

### The meta pair

The two buttons above the stick, held together, are the meta key. A player
does not hold them by accident, because they are away from the play hand.

| Chord | Where | Result |
| --- | --- | --- |
| Hold the pair for 2 seconds | In a game | Back to the menu |
| Hold the pair and pull the stick down for 3 seconds | On the menu | Kiosk settings |
| Hold the pair for 2 seconds | In the kiosk settings | Close the settings |

The kiosk settings have a harder chord because they can shut down the Pi.
[The kiosk settings](cabinet.md#the-kiosk-settings) tells what they show and
do.

### How to draw it

`panel.js` is the one place that knows the shape. The kiosk gives it to every
page as `navigator.arcade.panel`.

```html
<arcade-panel buttons="0"></arcade-panel> Play
<arcade-panel buttons="8 9" stick="down"></arcade-panel>
<arcade-panel stick="lr" player="1"></arcade-panel>
```

```js
const panel = navigator.arcade.panel;
element.innerHTML = panel.svg({ buttons: [0], player: 2 });   // SVG markup
panel.draw(ctx, x, y, { buttons: [0], player: 1 });           // pixels on a canvas
```

| Option | Value |
| --- | --- |
| `buttons` | The indexes to light. |
| `stick` | `left`, `right`, `up`, `down`, `lr`, `ud`, `all`, or a list of directions: the directions to show. |
| `player` | 1 to 4, for the lit color. Leave it out for all players. |
| `scale` | `draw` only: the size of one cell. The map is `panel.WIDTH` x `panel.HEIGHT` cells. |
| `dim` | `draw` only: the color of the parts that are not lit. |

`panel.colorOf(player)` gives the lit color, for text or shapes that go with
the map.

## The menu

The menu is a shelf of 3D game boxes above a retro grid floor, with a screen
that shows the demo of the game that has the focus. The stick chooses a
game, the main button plays it, and the two buttons of the right column jump
5 games ([What each position does](#what-each-position-does)).

The menu is made from the design system and adds four parts of its own:

- **Backdrop.** Sky, stars, a horizon line, and a floor of lines that moves
  to the player. The title screen adds a sun.
- **Shelf.** Each game is a box with a front (the cover), sides and a top.
  The box with the focus is in the middle, near the player and face on, and
  moves slowly. The other boxes stand at an angle and are darker with
  distance. The shelf moves on a spring. At an end of the shelf the row
  bumps and comes back.
- **Screen.** A TV that shows the cover of the game with the focus, then its
  demo after 1 second. A change of game shows static for a moment.
- **Text.** The name, players, genre, year, description and author of the
  game with the focus.

A game with no accent color gets a color from the neon colors.
[The game standard](game-standard.md#cover) tells what a game with no cover
gets.

Scenes:

- **Power-on to title screen:** the boot splash is the title screen without
  its prompt: the logo, the sun that comes up behind the floor, and a
  `NOW LOADING` line with a row of blocks. The desktop behind the menu has
  the same picture, so the scene does not change until the menu is there.
  At shutdown the sun goes down. [The boot splash](build.md#the-boot-splash)
  has the tool that draws the pictures of the splash.
- **Title screen to menu:** the menu comes in from near the player.
- **Menu to game:** the menu flies at the player, the screen goes white,
  and the game comes on from a line, as a tube does.
- **Game to menu:** the picture goes to a line, then to a dot, and the menu
  comes back.
- **No input for 3 minutes:** the menu shows the title screen again.

## Sound

`ui/sound.js` makes each effect from an oscillator; there are no sound
files. Use it as a module:

```js
import { play } from '/ui/sound.js';
play('move');
```

| Name | When |
| --- | --- |
| `move` | The focus moved. |
| `edge` | The focus cannot move in that direction. |
| `select` | The player selected a choice. |
| `back` | The player went back or closed a thing. |
| `open` | A panel opened. |
| `ok` | An action was successful. |
| `error` | An action failed. |
| `wake` | The title screen opened the menu. |
| `launch` | A game starts. |

Rules: one effect for one input, each shorter than half a second. The sound
of a game is more important than the sound of the menu.

**Levels.** Each menu effect has the loudness of the `ui` level class of the
games: -18 LUFS peak loudness (the loudest 100 ms), true peak -2 dBFS or
lower. So the menu and a game's join, count and timer ticks are equally
loud, and going from the menu into a game is not a jump in loudness. Each
effect has its own `trim` in `SOUNDS`, because a short square blip and a
long sweep are not equally loud at one gain. `just measure-audio menu`
renders each effect offline with `schedule()` and fails one that is more
than 2 LU from the target. `LOUDNESS` in `ui/sound.js` must be the `ui`
class of the standard. The numbers and the reasons are in
[the sound standard](sound.md#the-standard).

**Design.** The design system owns the menu's sound; `ui/` is not a game.
The menu does not use the kit's mixer: it plays one short effect at a time,
so it needs no limiter, no ducking and no crowd rule, only gains that are
measured against the same standard. Each effect stays below -2 dBFS alone.

**Into a game.** `launch` plays (0.44 s), the menu moves away for 450 ms,
and then the game's page loads and starts its lobby song at -18 LUFS. So
there is a short silence between the two, and both are at the same level.

The games have their own sound engine and their own standard for levels,
music and effects: [Sound](sound.md).

## Fonts and licenses

Press Start 2P and Chakra Petch have the SIL Open Font License 1.1. The
license files are next to the fonts in `ui/fonts/`. The kiosk has no
network, so a page must not load a font from the network.
