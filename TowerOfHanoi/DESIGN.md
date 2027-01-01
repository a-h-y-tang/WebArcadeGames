# Stone upon Stone: design

## Concept

Tower of Hanoi, reworked as the rebuilding of the temple under Zerubbabel. The rule that a larger
stone never rests on a smaller one is the old game's rule; the theme changes names, text and art.
The folder and the catalogue id (`tower-of-hanoi`) keep their old names so that links still work.

## Mechanics

A building is an array of places, each a stack of stone sizes from the bottom up. A move takes the
top stone along a road to an empty place or onto a larger stone. The last place is the Temple; a
course ends when every stone is there.

| # | Course | Stones | Places | Roads | Start | Fewest moves |
|---|---|---|---|---|---|---|
| 1 | The Decree of Cyrus | 3 | 3 | open | Quarry | 7 |
| 2 | The Altar First | 4 | 3 | open | scattered | 13 |
| 3 | Cedar from Lebanon | 4 | 3 | open | Quarry | 15 |
| 4 | The Foundation Laid | 5 | 4 | open | Quarry | 13 |
| 5 | A Great Shout | 5 | 3 | open | scattered | 19 |
| 6 | The Work Hindered | 3 | 3 | next place only | Quarry | 26 |
| 7 | Build the House | 5 | 3 | open | Quarry | 31 |
| 8 | Be Strong and Work | 6 | 4 | open | Quarry | 17 |
| 9 | Stone upon Stone | 3 | 3 | one way round | Quarry | 21 |
| 10 | Great Stones | 6 | 3 | open | scattered | 45 |
| 11 | The Day of Small Things | 5 | 4 | next place only | Quarry | 57 |
| 12 | The Headstone | 8 | 4 | open | Quarry | 33 |

**Points:** `1000 × fewest ÷ moves − 50 × hints − 100 × restarts`, at least 100.
The move count never goes down, or undo could turn any attempt into a perfect one.

## Controls

See the README. A press lifts the stone at once. If the pointer then moves more than 10 pixels it is
a drag and letting go sets the stone down; otherwise it was a tap and the stone stays lifted.

## Code

| File | Holds | Touches the page |
|---|---|---|
| `courses.js` | the course list | no |
| `rules.js` | roads, legal moves, solver, points | no |
| `scores.js` | scores, reached course, saved journey, practice bests | `localStorage` only |
| `game.js` | the state and every change to it | through `say`, `refresh`, `show` |
| `draw.js` | the canvas | canvas |
| `ui.js` | input, numbers, menu screens | yes |

They are plain scripts that share globals, like the other games here, so the page opens straight
from disk and tests can read the state.

**Solver.** `createSolver()` numbers every possible building and searches backwards from the
finished one, breadth first. That gives the fewest moves from *any* building, so one table serves
the fewest-moves figure, hints and Show me, for every kind of road. The largest course has 65,536
buildings.

**Saves.** The saved journey holds the list of moves, not the board. Loading replays it by the
rules, so a damaged or edited save cannot produce an impossible board; it is ignored. A finished
score stays saved until it is signed.

**Screen.** The board takes the height left by the header and buttons, and the canvas is drawn at
its real size, so nothing scrolls and text stays sharp. Stones are sized from the board.

## Bugs found in the old game

- Pressing Solve recorded a perfect result as the player's own best.
- Ctrl+R, the browser's reload, also reset the puzzle.
- Clicks used screen pixels against a fixed 600 pixel board, so they missed whenever it was scaled.
- The solver only knew the way from the starting position, so Solve threw the player's work away.

## Bugs found while building and reviewing

- A hidden Start button kept the focus for a moment, so a quick Space started the journey over.
  `hideOverlay()` now lets go of it at once.
- A stone lifted again while still moving was drawn twice.

## Assumptions

- **Undo is free but the move still counts**, and **restart asks twice** in a journey because it
  costs points. In practice both are free.
- **A refused move:** if the road is there but the stone below is smaller, that smaller stone is
  lifted instead, as in the old game. If there is no road, the stone stays in hand.
- **Equal scores:** the older one stays ahead. 12,000 is the most a journey can earn.
- **Starting at a later course** gives no points for the ones skipped.
- **A new journey** replaces the saved one with its first move, not before.
- **Practice bests** still use the old key `tower-of-hanoi-best`. A stored best below the fewest
  possible is ignored. A building finished with a hint or Show me is not recorded.
- **Verses** are from the King James Version, some shortened.
