# Stone upon Stone

The Tower of Hanoi puzzle, set at the rebuilding of the temple in Jerusalem. Carry every stone
to the Temple, one at a time. A larger stone never rests on a smaller one.

> …before a stone was laid upon a stone in the temple of the LORD. (Haggai 2:15)

## How to play

Open `index.html` in any browser. There is nothing to build or install.

| Action | Mouse or touch | Keys |
|---|---|---|
| Lift the top stone of a place | Click or tap the place | `1` to `4`, or `←` `→` and `Space` |
| Set it down | Click or tap another place, or drag it there | the same |
| Put it back | Click or tap its own place | the same |
| Undo, hint, restart | The buttons | `U`, `H`, `R` |
| Pause | **Menu** | `P` or `Esc` |

While a stone is lifted, the places that can take it are outlined in green.

## The journey

Twelve courses follow the work from the decree of Cyrus (Ezra 1) to the headstone (Zechariah 4).

- Some have a fourth place, the Court.
- Some start with the stones already scattered.
- On some, the roads join a place only to the next one, or go one way round. Arrows show them.

Each course is worth **1000 points** if built in the fewest possible moves, and less in proportion
for more moves. A hint costs 50 points and a restart 100. Undo is free, but the move it takes back
still counts. A finished course always earns at least 100.

The journey is saved after every move, so you can leave and **Continue** later. Any course you have
reached can be chosen as the start of a new journey. **Finish now** ends a journey early and keeps
its points.

The **top five** scores are kept in this browser with your name, and open from **High scores** on
the menu.

## Practice

The classic puzzle with 3 to 8 stones and three places. The fewest moves for each number of stones
are kept. **Show me** finishes the building from wherever the stones are.

## Files

- `courses.js`: the twelve courses
- `rules.js`: the rules, the solver and the points
- `scores.js`: everything kept in the browser
- `game.js`: the state of play
- `draw.js`: the canvas
- `ui.js`: buttons, keys, pointer and menu
- `tests/`: Playwright tests, run with `npx playwright test TowerOfHanoi`

`DESIGN.md` explains how it works and why.
