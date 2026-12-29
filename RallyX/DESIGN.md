# Rocks of the Wild Goats: design

## Concept

A maze chase in a world larger than the board. Gather every friend while search
parties close in. The one supply, grain, is food, defence and bonus at once, so
every handful for the goats is paid for.

The game was Rally-X: cars, flags, fuel and smoke, with one saved score. The name
was an arcade trademark. The rules and controls are the same. The theme, places,
caves, bread, scouts, menus and high scores are new. The folder and the `rally-x-`
storage keys keep the old name, so links and saved best scores still work.

Rally Chase, also in this collection, has open crossroads and carts. This one has
narrow mazes with dead ends, and caves to get out of them.

## Files

| File | What it holds |
|---|---|
| `places.js` | the twelve places: name, verse, maze, difficulty, colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture and the map; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**Maze.** 21 × 21 tiles of 40 units. A depth-first search carves the odd cells, and
then some walls are opened to make loops: 34% of those that could be in the first
place, 18% in the last. The random numbers are seeded from the place, so each is
the same every time.

**Layout.** The runner starts in the middle. Caves go in dead ends, hollowed out of
a wall if the maze has too few, so a cave is never in the way. Each searcher starts
at the tile furthest from the runner and from the searchers before him.

**Running.** The runner keeps to the middle of the paths. A wanted turn waits until
it is possible; turning back works anywhere.

**Goats.** A handful costs 6 grain and lands a third of a tile behind the runner. A
herd stays three seconds, and holds a searcher who comes within 18 units for three.

**Searchers** choose a way at the middle of each tile by the walking distance to
their quarry, and never turn straight back. A scout's quarry is up to four tiles
ahead of the runner until he is within four tiles himself. The runner's speed is
130; theirs goes from 84 to 110, so the runner can always outrun them.

**Caves** are `caves[i]` and `caves[i ^ 1]`. Coming out, `atMouth` stops the cave
from leading straight back in until the runner leaves its tile.

**A step**, in order: the runner, caves, goats, searchers, eating, gathering, being
caught. Gathering comes before being caught, so the last friend counts if both
happen together.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between places) and
`over`, with `won` for the last place.

## Screen

A CSS grid gives the board whatever room the map and figures leave. `fitBoard()`
measures it and shows about 560 × 420 units of the world in that shape, never less
than 340 either way. Upright, the map sits beside the figures; on a phone held
sideways they go above the touch buttons, either side of the board. Canvases use
real device pixels, up to three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `rally-x-best` | best score, from before the list existed |
| `rally-x-scores` | the top five: `[{ name, score, place }]` |
| `rally-x-reached` | how many places are open |
| `rally-x-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`rocks-of-the-wild-goats.spec.js` has the original rules, `places.spec.js`
everything new, and `rocks-of-the-wild-goats.touch.spec.js` the phone. Tests turn
`autoStep` off and call `step()` themselves.

`playPlace` in `helpers.js` plays a place as a careful person might. Each one must
be cleared within three lives, so a change that makes a place unfair fails.

## Bugs fixed

- From the sixth level the chasers were as fast as the player, and then faster.
- Chasers started side by side in one corner and moved as one.
- Holding `Space` emptied the tank into a trail of smoke.
- `Space` pressed as the last life went started a new game before the result could
  be read.
- The board had a fixed size: too wide for a phone, and small on a large screen.
- Switching window left the game running.
- The best score was saved only when a game ended.

## Assumptions

1. **The player is a runner for David, not David,** so no biblical figure is
   caught. Searchers turn the runner back; nobody is hurt.
2. **Verses are from the King James Version,** which can be quoted freely. An
   ellipsis marks one that is cut short.
3. **"Friends" from the start.** Men gathered to David from Adullam on (1 Samuel
   22:2). Before that, the friends are the game's own.
4. **An empty bag costs a life,** as an empty tank did.
5. **The chase is made gentler early on** (two searchers, not two and then one more
   every level), because there are now twelve places to finish.
6. **A game over offers the same place again** with the score back at zero.
7. **Starting from a later place is allowed to reach the high scores.** It means
   fewer places to score in, so it is no advantage.
