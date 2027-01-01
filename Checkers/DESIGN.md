# Checkers — Design

## Concept

Checkers, or draughts, against the computer at twelve tables set out around a church,
from the front porch to the elders' table. The name is the game's ordinary one and
nobody's trademark, so it stays. You are still red, and the computer is still black.

## Mechanics

The rules are American checkers, unchanged from the first version:

- Men move one square diagonally forward. Kings move one square either way.
- A piece jumps an enemy next to it into the empty square beyond. A jump must be
  taken when there is one, and goes on as long as it can.
- A man that reaches the far row is crowned, and its turn ends there.
- A side with no pieces, or no move, loses.

Draws are new. Before, two kings could chase each other for ever. A game is drawn when
a position comes up three times, or after 40 moves each without a jump or a man moved.

### The twelve tables

`tables.js` holds each table's verse, tip, board colours and the strength of the
computer there. You go first at odd tables and Black at even ones, as players take
turns to do.

### The run, tries and score

- A win pays `winPoints()` and opens the next table. A loss takes one of three tries.
  A draw takes nothing and is played again.
- Hints, undos and restarts each cost points, never tries. Going back part way through
  a jump is free, since nothing has been learnt by it.
- The run ends at the last try, after table twelve, or by choice from the menu.

## Controls

Listed in [README.md](README.md). They are the same as before, choose a piece and then
a square, with the keyboard added. Turns, hints and the square under the keyboard
cursor are read out through a live region, by the usual numbers, 1 to 32.

A jump can be played by clicking its next square or any square further along. What is
then forced is played for you. Only at a fork does the game wait for the next click.

On an iPhone 13 a square is 46 pixels across. Everything is a button on every device,
so the shared touch layer adds no bar and only hides the keyboard help.

## The computer

`bestTurn()` in `rules.js` is alpha-beta search, going one turn deeper each time until
it has looked at `nodes` positions. Counting positions rather than time makes its
strength the same on every device. It never stops to judge in the middle of an
exchange. `slip` is the share of turns it plays at random.

`judge()` counts pieces first, then men near a crown, men left at home and the middle.
The side ahead is paid for trading and for bringing its kings closer, or it would
wander. A small random amount is added to each choice so that games differ.

The strengths were set with simulated games (the script is not in the repository):
24 to 40 games for each player at each table, with a draw counting half. The share of
points won, in per cent:

| Player | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| One turn ahead, 30% slips | 73 | 30 | 25 | 8 | 5 | 8 | 0 | 1 | 3 | 0 | 0 | 0 |
| 60 positions, 15% slips | 95 | 70 | 55 | 35 | 30 | 26 | 8 | 5 | 3 | 0 | 0 | 0 |
| 800 positions, 5% slips | 98 | 100 | 91 | 84 | 73 | 75 | 48 | 23 | 25 | 2 | 6 | 3 |
| 3,000 positions | 100 | 100 | 98 | 94 | 100 | 88 | 88 | 92 | 73 | 35 | 19 | 6 |

The hint player won 63% at table 12 (8 games). The old opponent, which looked six turns
ahead, won 90% at table 1, 58% at table 7 and 18% at table 12 (14 to 20 games at each).
The slowest reply seen on a desktop machine was 48 ms. No person has play-tested the
tables.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | The board, the rules and the computer. Never touches the page |
| `tables.js` | The twelve tables |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, help and the run |
| `draw.js` | The board |
| `ui.js` | Words, menus, input and fitting the screen |

- Only the 32 dark squares are stored, numbered in reading order.
- Positions are never changed, only replaced, so undo is a list of them.
- A turn is one thing, `{ from, path, takes }`, however many jumps it has. While you
  choose at a fork, `game.draft` holds the first part and `game.pos` is still the
  position before.
- There is one timer, for Black's reply or the coming result. Anything that changes
  the turn clears it first.
- The rules change at once; sliding is only drawing, and is skipped under
  `prefers-reduced-motion`.
- `fitBoard()` makes the board the largest square the window has room for, and puts
  everything else beside it in a short, wide window.

### Storage

| Key | Holds |
|---|---|
| `checkers-scores` | Top five: name, score, table |
| `checkers-name` | The last name signed |
| `checkers-reached` | The last table that may be started from |
| `checkers-run` | The run, with the position after each turn |

A finished run stays saved, marked `ended`, until it is signed. If the page closes
first, the next visit puts the score in the list under the last name used. With storage
blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **A game could go on for ever**, with no draw.
2. **When two jumps ended on the same square**, the game picked one for you.
3. **A click on the next square of a longer jump did nothing**; only the last one worked.
4. **The computer judged positions in the middle of an exchange**, and played the same
   game every time.
5. **A refused click said nothing**, such as on a piece that may not move because
   another must jump.
6. **The result covered the last move at once**, and pieces changed places without
   being seen to move.
7. **The board was cut off** in short windows and on phones held sideways.
8. **Kings were marked with a character** that some phones do not have.
9. **No keyboard play**, and nothing for screen readers.
10. **One opponent, no score, hint or undo**, and nothing kept between visits.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **"More levels" are tables with a stronger computer.** The rules are not altered.
- **No Bible theme on the board itself.** The project's guide leaves classic board
  games free of one; the tables and verses are a light touch.
- **The top five is for runs**, not single games.
- **R restarts the game**, as before, but now costs points like an undo and can itself
  be undone.
- **Undo, and the count towards a draw, do not reach back past reloading the page.**
  Only the position is saved.
- **Quotations are from the King James Version**, some shortened.
- **The branch is `checkers-polish`**, because `checkers` is still there from the pull
  request that first added the game.
