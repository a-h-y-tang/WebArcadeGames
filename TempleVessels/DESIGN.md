# Temple Vessels: design

## Concept

A dig-and-climb platform game about bringing the temple vessels home (Ezra 1). The
runner cannot jump or fight. The one thing to do about a guard is to dig a hole in
his way, and the hole closes again, on him or on you.

## Files

| File | What it holds |
|---|---|
| `levels.js` | the twelve storehouses: name, verse, hint, colours, map |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay`, `updateHud` and `letGo` in `ui.js`. The code
says `GOLD` for a vessel, `BAR` for a rope and `EXIT` for a ladder home.

## Mechanics

**Map.** 30 by 18 cells, written as text; `levels.js` lists the characters.
`tileAt` says what a cell is right now: a ladder home is empty space until the last
vessel is found.

**Moving.** Everybody moves a whole cell at a time, on a timer: 0.10 s to run, 0.12
to climb, 0.07 to fall, and 0.19 for a guard. The picture slides between cells.
Nobody steers in a fall.

**Holes.** A dug cell is a pit: its rim holds whoever is in it, even over open
space. Down drops through. After 5 s it is brick again.

**Guards.** Each takes the first step of the shortest way to the runner
(`routeStep`, a breadth-first search of the map). Guards do not see holes, which is
why digging works. If there is no way, or another guard is in it, they keep moving.
A buried guard is away for 2 s and comes back to his post only when the runner is
at least 5 cells off.

**Points.** Guards never stop coming, so only the first ten catches in a storehouse
pay. Otherwise the best score would go to whoever waited longest.

**A step**, in order: holes, the runner, being caught, each guard and being caught
by him, the way out.

**States.** `idle`, `running`, `paused`, `cleared` (the card between storehouses),
`gameover` and `won`. `waiting` is a fresh start within `running`: time stands
still until the player moves or digs.

## Screen

`fitBoard()` always shows all 18 rows. It shows all 30 columns if a cell comes to
18 pixels or more; if not, it makes cells up to 20 pixels, shows fewer columns, and
the view follows the runner. Upright phones have the touch buttons below the board,
and sideways ones have them either side. The canvas uses real device pixels, up to
three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `temple-vessels-best` | best score |
| `temple-vessels-scores` | the top five: `[{ name, score, level }]` |
| `temple-vessels-reached` | how many storehouses are open |
| `temple-vessels-name` | the last name used |
| `lode-runner-best` | best score from the first version; only read |

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`temple-vessels.spec.js` has the rules of the first version, `storehouses.spec.js`
the maps and the new rules, `menus.spec.js` the menus, scores and screen sizes, and
`temple-vessels.touch.spec.js` the phone. Tests turn `autoStep` off and call
`step()` themselves. The rules use no random numbers.

Two tests guard the maps. One checks that from every place that can be reached,
every vessel and the way out can be reached too, so there are no dead ends. In the
other, `playLevel` in `helpers.js` plays each storehouse against its guards with
five seeds, and at least two must clear it within three lives.

## Bugs fixed

- The second of the three storehouses could not be cleared. The only ladder off its
  stone floor was behind a guard. It has a second ladder now. The third gets one
  too, because its floor was a dead end with guards coming.
- A guard right below or above you with no ladder at hand stood still.
- A guard whose post you were near came back on top of you.
- A guard who fell into a hole you were in was trapped, for points, and did not
  catch you.
- Trapping the same guard again and again paid for ever.
- A lost life and a new storehouse began at once, with no word of what happened.
- `Space` pressed as the last life went skipped the result.
- Leaving the window did not pause.
- On a phone the whole page was shrunk to fit, with cells about 13 pixels wide.

## Assumptions

- The name stays: it is not a trademark. Another game's title was still in comments
  and in the key for the best score; the comments are gone and the key is only read,
  so old best scores count.
- The rules and controls are the same. Smarter guards are a fix, not a new rule:
  they always chased, but got stuck.
- The first version's three maps are storehouses 1, 3 and 7, with the ladders above
  added and one guard in 7 moved.
- The order from gentle to hard is a judgement, helped by how often `playLevel` is
  caught. No person has played them all through.
- Verses are from the King James Bible, some shortened to the part that fits.
- "Finish with a top five score" includes running out of lives.
