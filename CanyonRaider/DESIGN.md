# Good Tidings: design

## Concept

A messenger runs up twelve rocky valleys to Zion with the news of Isaiah 52. It is the
former Canyon Raider, a jet shooting its way up a canyon, with the same rules told as a
different story:

| Canyon Raider | Good Tidings |
|---|---|
| jet, throttle | messenger, pace |
| bullets, six at most | calls, six at most |
| gunboat 30, helicopter 60 | flock 30, rider 60 |
| fuel, fuel depot 80 | strength, well 80 |
| bridge 500 | watchman's gate 500 (Isaiah 52:8) |
| endless sections | twelve valleys, four to six gates each |

Nobody is hurt: people who hear the news leave the path rejoicing.

## Files

| File | Holds |
|---|---|
| `valleys.js` | the twelve valleys, as data |
| `scores.js` | everything kept in `localStorage`, checked as it is read |
| `game.js` | the rules; `step(dt)` moves the whole game on |
| `draw.js` | the picture; it changes nothing |
| `ui.js` | HUD, menus, keys, fitting the board, the frame loop |

They are classic scripts, loaded in that order, so the tests can use every name directly.

## The valley

The board is always 480 units wide, and shows 480 to 760 units of height, depending on
the window. `y` grows up the valley, `distance` is the messenger's own `y`, and
`screenY()` turns one into the other.

`rows` holds the two walls for every 20 units. The middle and the width each move towards
a random aim by at most 5 a row, so a wall can always be steered away from. `pathAt(y)`
blends between rows. It is used for the picture and for falls alike, so what you see is what you hit.

Rows are made 860 units ahead. Each may hold one thing:

- a **gate** every 52 rows, with two clear rows either side;
- a **well**, at the latest every `wells` rows (gates can put it off by a few), so strength never
  depends on luck;
- otherwise, by chance, a flock, a rider or a stone, at least three rows from the last thing.

A **stone** waits at the nearer wall until it is 300 units ahead, rolls to the other, and
stays there.

## Rules worth knowing

- **Pace** changes by 150 a second each second, between 0.6 and 1.65 of the valley's own, and
  stays where it is put. Every gate adds 3.
- **Strength** falls 5.2 a second, in proportion to pace. A well gives 55 a second while
  touched, so slowing down there is worth it.
- **Calls** climb 520 a second as seen from the messenger, whatever the pace, and carry
  400: no further than the shortest board shows. Each step is checked along its whole
  length, and the nearest hearer takes the call.
- **A fall** costs a life, clears 200 units around the messenger (never a gate) and gives
  1.6 seconds of safety. A gate met shut is pushed through without points, so it
  can only cost one life.
- **Every valley** pays 1000 and 5 for each point of strength left. The fourth and eighth give a life,
  up to five. The twelfth wins the game.

## What is saved

| Key | Value |
|---|---|
| `canyon-raider-scores` | the top five: `[{ name, score, valley }]` |
| `canyon-raider-reached` | how many valleys are open |
| `canyon-raider-name` | the last name used |
| `canyon-raider-best` | the best score; the key Canyon Raider used |

Damaged entries are dropped. If the browser refuses storage, memory is used until the
page closes. A game left early, by the menu or by closing the page, is saved under the last name.

## Screens

`fitBoard()` gives the board the largest size that leaves room for the HUD and the touch
buttons: below the board on an upright phone, either side on one held sideways. Leaving
the window pauses the game.

## Bugs fixed

- Depots came at random, so a tank could run dry with none on the way.
- A bridge inside the stretch cleared after a crash was never built, and its section
  never ended. Gates are now always there.
- The page failed to start where the browser blocks storage.
- The page was 786 pixels high whatever the window, so small ones had to scroll.
- A key held while the window lost focus stayed held, and the game ran on behind other windows.
- Holding Space when the last life went skipped the result and began a new game.
- Ctrl+A and Ctrl+D steered.

## Tests

`good-tidings.spec.js` has the rules; `valleys.spec.js` the twelve valleys, scores, saves, keys and
window sizes; `good-tidings.touch.spec.js` a phone. In `valleys.spec.js` a simple player
(`playValley` in `helpers.js`) runs every valley with eight seeds: it must finish all of
them, and at least six within three lives.

## Assumptions

- **The name.** "Canyon Raider" stood close to a trademarked title and was a war game, so
  it was given a Bible theme, as `CLAUDE.md` asks. The folder, the catalogue id and the
  storage keys keep the old name, so that links and saves still work.
- **More levels** means twelve valleys with an end, in place of endless sections. An old best score
  came from the endless game and may be hard to beat; it is kept all the same.
- **The news** is that of Isaiah 52, that the exiles may come home. Points are for how the run went, and
  nothing in the game is a prize for faith.
- **River Raid**, a game much like this one, is being reworked as Bread upon the Waters (#412). This one
  has a path and not water, rolling stones, a pace that holds, and several calls at once.
- **Distance** is no longer shown, since gates passed say how far along a valley you are.
