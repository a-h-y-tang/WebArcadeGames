# A Hair's Breadth: design

## Concept

Clay goes up from a corner of the field, arcs over, and comes down. Put a stone on
it before it lands. Five that land end the run.

The game was Skeet Shooter: clay pigeons, one endless run, one saved score. What you
do is the same. David's men practised the sling (1 Chronicles 12:2), and the
Benjamites could "sling stones at an hair breadth, and not miss" (Judges 20:16), so
the clays are a potter's cast-off plates, cups and jars. The ranges, the cups, jars,
sparrows and pairs, the wind, the streak, the hair's breadth, aiming by key, the
menus and the high scores are new. The folder and the `skeet-` storage keys keep the
old name, so links and saved best scores still work.

## Files

| File | What it holds |
|---|---|
| `ranges.js` | the twelve ranges: name, verse, what goes up, pace, wind, light |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)`, `fireAt(x, y)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**World.** 700 by 500 units, as before. Clay is stored by its centre.

**Clay** leaves a bottom corner towards the middle. Each range has a `pace`: speeds
are multiplied by it and gravity by its square, so a quicker range has the same arcs
in less time. In still air none leaves by the top or the sides.

**Throwing.** `fireAt` hits the nearest clay whose edge is within `HIT_SLOP` of the
point, at once. A finger is allowed at least `FINGER` CSS pixels from the centre,
because on a phone a plate is only 18 pixels across. The inner three tenths of the
reach is a hair's breadth and pays double. Throws are unlimited, as before; an empty
one ends the streak, and each range starts a new one.

**Ranges.** Each has a fixed number of clays in a random order, some in pairs, one
from each corner. It ends when the last has gone, broken or not.

**Misses** run through the whole game, and `MAX_MISSES` (5) end it. Clearing a range
takes one away.

**Points.** `payHit` pays at the streak's present multiplier, then lengthens the
streak. A jar's first stone pays nothing but counts towards the streak.

**Chance.** Everything random goes through `random()`, so `seedRng(n)` replays a range.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between ranges) and
`over`, with `won` after Hebron.

## Controls

| Input | Action |
|---|---|
| Mouse | aim; left button throws |
| Touch | tap where the stone should go |
| Arrow keys or WASD | move the aim, gathering speed |
| `Space` or `Enter` | throw; also the main button of any menu |
| `P` / `R` | pause / new game from this range, once play has stopped |

## Screen

The board always shows the full width. `fitBoard()` makes it as wide as fits, then
gives spare height to the sky above and the grass below (`viewH`, 530 to 900), where
nothing happens, so a tall phone and a wide monitor play the same game. The canvas
uses real device pixels, up to three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `skeet-best` | best score, from before the list existed |
| `skeet-scores` | the top five: `[{ name, score, range }]` |
| `skeet-reached` | how many ranges are open |
| `skeet-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used.

## Tests

`rules.spec.js` has the rules of play, `ranges.spec.js` the twelve ranges,
`menus.spec.js` menus, scores, keys, the mouse and window sizes, and
`hairs-breadth.touch.spec.js` the phone. Tests turn `autoStep` off and call `step()`
themselves. `playRange` in `helpers.js` plays a range with a slow, unsteady hand.

## Bugs fixed

- The board was a fixed 700 pixels wide, and off the edge of a small window.
- Switching window left the game running, and clays were lost unseen.
- A key pressed as the run ended skipped the result.
- Clays on a phone were hard to hit: a finger was allowed no more than a mouse.
- A damaged saved best score showed as `NaN`.
- Every run sent up the same clays in the same order.

## Assumptions

1. **The name changed for the theme, not for a trademark.** "Skeet Shooter" is a plain
   description, but the site's rules ask for a Bible theme when a game is reworked.
2. **The clay practice is made up.** The Bible names the slingers and the places, not
   this. Judges 20:16 is quoted for the skill only.
3. **Twelve ranges replace the endless run,** so a game can be finished. The old best
   score is kept, though a clay was worth one point then.
4. **Empty throws still cost nothing but the streak,** as before.
5. **Sparrows are startled, not hurt.** They fly off the top of the sky.
6. **Starting from a later range is allowed to reach the high scores.** It means fewer
   ranges to score in, so it is no advantage.
7. **Verses are from the King James Version,** which can be quoted freely.
