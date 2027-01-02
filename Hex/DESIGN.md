# Hex — Design

## Concept

Hex, the connection game found by Piet Hein (1942) and John Nash (1948). You cross the
board against the computer in twelve places where people in the Bible found a way
through, or play a friend. *Hex* is the game's common name, short for hexagon, so it
stays. The code began as a copy of this repository's Gomoku and keeps its shape.

## Mechanics

Turns, neighbours and winning are as before. One rule was mended:

**The swap** used to recolour the first stone where it lay. That was unfair, because the
two sides cross in different directions: a cell can be good for Red and poor for Blue, so
Red could open where a swap was worthless. The stone is now also turned over the long
diagonal (`mirror()`), which is the usual rule. Turned over and recoloured, a board is the
same game with the sides exchanged.

### The twelve places

`places.js` holds each place's board size, opening side, verse, tip and the strength of
the computer. Boards grow from 5 to 11. Blue opens in three, always near an edge. Blue
may swap in the others from place four on.

### Journey, tries and score

- A win pays `winPoints()`, then the next place opens. A loss takes one of three tries.
- Hints, undos and restarts cost points, never tries.
- The journey ends at the last try, after place twelve, or by choice from the menu.

### Two players

`duo` marks a game between two people. It uses the 11 by 11 board, is saved on its own,
and does not touch the journey.

## The computer

`think.js` is a Monte Carlo tree search with all-moves-as-first (RAVE) values.

1. `bestMove()` wins at once if it can, or else blocks a win. It never misses either.
2. Otherwise `search()` finishes the game `playouts` times. Random play mends a bridge
   that has just been broken into, which makes the results far more telling.
3. For the share of moves given by `slip`, it takes one of its better ideas instead of
   the best.
4. Before answering a first stone it averages five short searches, and swaps if answering
   is worth less than `FAIR`. A single search sometimes went astray and took a worthless
   corner. In 40 to 100 trials on each of four board sizes, the average never put a corner
   below `FAIR`.

Counting games rather than time makes its strength the same on every device.

The strengths were set with simulated games (the scripts are not in the repository).
Share of games won by players who try out 50, 300 and 1500 games a move:

| Place | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 50 | 95% | 83% | 65% | 47% | 28% | 18% | 2% | 4% | 0% | 0% | 0% | 0% |
| 300 | 98% | 97% | 95% | 80% | 65% | 70% | 58% | 42% | 28% | 17% | 20% | 0% |
| 1500 | 97% | 100% | 98% | 93% | 93% | 86% | 100% | 71% | 56% | 54% | 50% | 33% |

Early places had 60 games a figure, the last three only 7 to 34, so read those loosely.
Two small changes came after: a steadier look before a swap, and place twelve went from
4000 games a move to 3200. The slowest reply was 452 ms on a busy desktop machine. The
page waits while it thinks. No person has play-tested the places.

## Controls

Listed in [README.md](README.md). The game's own buttons are used on every device, so
the shared touch layer adds no bar and only hides the keyboard help.

On an iPhone 13 the cells of the full board are about 23 pixels wide, too small to tap
reliably. When cells are under 40 pixels wide on a touch screen, a tap only marks one
(`marksFirst()`), with lines across the board that show past the finger. **Place stone**
or a second tap plays it. Letting go off the board cancels, with a finger or a mouse.

Stones carry a bar that runs the way their side is going, so they can be told apart
without colour. Turns, hints and marked cells are read out through a live region, with
columns a to k and rows counted from the top.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | The board and the rules. Never touches the page |
| `think.js` | The computer and the reasons for hints. Never touches the page |
| `places.js` | The twelve places |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, help and the journey |
| `draw.js` | The board |
| `ui.js` | Words, menus, input and fitting the screen |

- The list of moves is the whole state of a game, with `SWAP` (-1) as a move. Undo
  shortens it, saving writes it down, and a `Table` is rebuilt from it.
- There is one timer, for Blue's reply or the coming result. Anything that changes the
  turn clears it first.
- `fitBoard()` makes the board as large as the window has room for, and puts everything
  else beside it in a short, wide window.

### Storage

| Key | Holds |
|---|---|
| `hex.scores` | Top five: name, score, place |
| `hex.name` | The last name signed |
| `hex.reached` | The last place that may be started from |
| `hex.journey` | The journey, with the moves so far |
| `hex.duo` | The moves of the game for two players |

A finished journey stays saved, marked `ended`, until it is signed. If the page closes
first, the next visit puts the score in the list under the last name used. With storage
blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **The swap was unfair**, as explained above.
2. **Any key started a new game** once one was won, and **R** threw a game away with no
   way back.
3. **The result covered the board at once**, before the winning chain could be seen. The
   chain is now outlined, and there is a pause.
4. **The fixed-size board** did not fit short windows, was blurry on sharp screens, and on
   a phone a tap could land on the wrong cell.
5. **It needed a second person**, and had no score, undo, hint or save.
6. **A refused click said nothing**, and there was no keyboard play or screen reader text.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **"Levels" are places with a bigger board and a stronger computer.**
- **The setting is light**: names, verses and tips. A classic board game does not need
  more.
- **The top five is for journeys.** A game between two people has no score.
- **R clears the board**, costs points like an undo, and can itself be undone until your
  next stone or until the page is reloaded.
- **Quotations are from the King James Version**, some shortened.
- **The branch is `hex-polish`**, because `hex` was used by the pull request that first
  added the game.
