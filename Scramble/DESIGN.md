# Ravens of Cherith: design

## Concept

> And it shall be, that thou shalt drink of the brook; and I have commanded the
> ravens to feed thee there.
> — 1 Kings 17:4

Fly a raven down the ravine of the brook Cherith with bread for Elijah. Its strength
is always running down, and one meal is never enough for the way. Drop pebbles on the
fig trees to shake down a meal, and call to move other birds out of the way.

The game was Scramble, which is the name of a 1981 arcade game: a jet with a laser and
bombs, one cave, one saved score. The rules, points and controls are the same; how
fast each flight goes and how quickly strength runs down now differ from flight to
flight. The name, the theme, the twelve ravines, the menus and the high scores are new. The folder
and the `scramble-` storage keys keep the old name, so links and saved best scores
still work.

| Was | Now |
|---|---|
| jet, laser, bomb | raven, call, pebble |
| fuel tank 80, +22 fuel if bombed | fig tree 80, +22 strength if a pebble hits it |
| rocket 50 | partridge, which flies straight up when a raven comes near |
| UFO 100 | hawk, gliding back up the ravine |
| zone checkpoints | resting places, marked by a heap of stones |
| base | Elijah, by the brook |

## Files

| File | What it holds |
|---|---|
| `flights.js` | the twelve flights: name, verse, difficulty, colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**World.** 400 units high, and 20 units (`COL_W`) for each column of a ravine. `camX`
is the left edge of the view. It moves at the flight's `speed`, and the raven with it.

**Ravine.** `ravine.floor[i]` is the height of the ground at column `i`, and
`ravine.roof[i]` how far the rock hangs down. `floorAt(x)` and `roofAt(x)` run straight
between them, for both the picture and the rules, so touching rock looks like touching
rock. Each flight has its own `seed`, so its ravine is the same every time and can be
learnt. The rock moves towards a new height every eight columns, and is never closer
than the flight's `gap`.

**Strength.** Starts at 100 and goes down by the flight's `burn` each second. Every
flight takes more than 100. Only a pebble on a fig tree gives any back. Calling at a
tree is worth the same 80 points but the figs are lost in the brook. That choice is the
heart of the game: the call is the safe way to clear the path, and the wrong one for a
hungry raven. There is a fig tree at least every 26 columns.

**Calls and pebbles.** A call flies level: four in the air at most, 0.16 s apart. A
pebble falls in a curve a little behind the raven: three at most, 0.3 s apart. Holding
the key goes on calling or dropping.

**Birds.** A partridge sits until the raven is within `TRIGGER`. A hawk glides back on a
wave between floor and roof. Neither moves until it is within `ACTIVE_RANGE`.

**Mishaps.** Rock, trees, birds and running out of strength each cost a raven. After
`DOWN_TIME` the next sets out from the last resting place (every 60 columns) at full
strength. For a moment it is safe and is kept off the rock. What has been moved on stays
moved on.

**The end of a flight** pays 1000, and 5 for each part of strength left. Every fourth
flight gives a raven more.

**States.** `idle`, `playing`, `down` (between ravens), `paused`, `cleared` (the card
between flights) and `over`, with `won` after the twelfth.

## Controls

| Keyboard | Phone | |
|---|---|---|
| arrows or `W` `A` `S` `D` | pad | fly |
| `Space` | Call | call |
| `B` or `X` | Drop | drop a pebble |
| `P` | ❚❚ | pause |

## Screen

The board always shows the ravine's full height. `fitBoard()` makes it as large as fits;
spare width shows more of the way ahead (`viewW`, 520 to 720). Upright phones have the
touch buttons below the board, sideways ones either side. The canvas uses real device
pixels, up to three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `scramble-best` | best score, from before the list existed |
| `scramble-scores` | the top five: `[{ name, score, flight }]` |
| `scramble-reached` | how many flights are open |
| `scramble-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used.

## Tests

`ravens-of-cherith.spec.js` has the rules, `flights.spec.js` the flights, scores, saves,
keys and window sizes, and `ravens-of-cherith.touch.spec.js` the phone. Tests turn
`autoStep` off and call `step()` themselves.

`flyFlight` in `helpers.js` flies a whole flight as a careful person might, reacting a
tenth to a quarter of a second late. It must finish every flight with three ravens, so a
change that makes a flight unfair fails.

## Bugs fixed

- Crashing into a tank, rocket or UFO paid its points.
- The picture drew the rock in steps, with sharp corners that caught the wing tips.
- A rocket stayed in sight as it went up through solid rock.
- A new jet could come back on top of an enemy and be lost at once.
- Holding `Space` when the last life went started a new game before the score was read.
- Switching window with a key down left the jet flying on, and the game running.
- `Ctrl` with a letter was taken as steering.
- A slow frame could carry a shot past a rocket without touching it.
- A best score was lost if the page closed before the game ended.
- On a phone the page was shrunk to fit, which made its text tiny.

## Assumptions

1. **The ravens, the bread, Elijah and the brook are from 1 Kings 17:1-7; the fig trees,
   partridges and hawks are made up.** Verses are from the King James Version, which can
   be quoted freely. Some are part of a longer verse.
2. **Nobody is hurt.** Birds that are called to fly off. A raven that meets with a mishap
   turns back, and another sets out.
3. **Twelve flights, mornings and evenings,** as the ravens came twice a day. The brook
   gets lower from flight to flight, as it did in verse 7.
4. **The first ravine is gentler than the old cave** and the later ones about as hard or
   harder, so that a new player can finish one.
5. **A game over offers the same flight again** with the score back at zero.
6. **Starting from a later flight is allowed to reach the high scores.** It means fewer
   flights to score in, so it is no advantage.
7. **`Space` starts, goes on and calls.** Presses in the half second after a game stops
   are ignored, as is a key held from before.
8. **No sound,** as before.
