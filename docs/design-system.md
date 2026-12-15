# The kiosk design system

This document tells how the kiosk menu looks, moves and sounds, and which
files give those qualities to a page. The files are in
`rootfs/opt/arcade/selector/ui/` and the kiosk serves them at `/ui/`.
A game can use them too: `<link rel="stylesheet" href="/ui/arcade.css">`.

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
| `ui/components.css` | The parts: title, logo, chip, key, panel, button, banner, blink, tube lines. |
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
| `--font-display` | Press Start 2P | Names, chips, button names. Upper case. Short text only. |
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
| `ui-logo` | The large chrome letters of the kiosk name. |
| `ui-label` | A short upper-case label in the display font. |
| `ui-chip` | A fact in a small box. `is-lit` gives it the accent color. |
| `ui-key` | A gamepad button in help text. `is-round` for A, B, X, Y. `is-pressing` for the button the player presses next. |
| `ui-panel` | A box for content above the page. |
| `ui-button` | One choice in a list. `is-focus` is the choice that A selects. `is-danger` for an action that stops the Pi. |
| `ui-banner` | A short message. |
| `ui-blink` | Text that goes on and off. |
| `ui-crt` | The lines and dark corners of a picture tube, above the page. |

Rules:

- Exactly one thing has the focus. It has the accent border and a light.
- Help text shows the button as a `ui-key`, then one word for what it does.
- A panel has one title, facts, then choices. The safe choice has the focus
  when the panel opens.

## The menu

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

A game with no cover gets a made cover from its title and accent color.
A game with no accent color gets a color from the neon colors.

Scenes:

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

Rules: one effect for one input, each shorter than half a second, and quiet.
The sound of a game is more important than the sound of the menu.

## Fonts and licenses

Press Start 2P and Chakra Petch have the SIL Open Font License 1.1. The
license files are next to the fonts in `ui/fonts/`. The kiosk has no
network, so a page must not load a font from the network.
