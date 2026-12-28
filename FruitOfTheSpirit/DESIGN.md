# Fruit of the Spirit — Design

A match-three puzzle on the theme of Galatians 5:22-23. The pieces are six kinds of
fruit; the code keeps the genre's name "gem" for them.

## Concept

The player swaps neighbouring fruit on an 8×8 board to line up three or more. There
is no clock: moves are the limit, so the board is something to read, not to race.

- **The nine gardens** are the levels, one named for each fruit in the verse, in
  order. Each has a goal, a number of moves, its own soil colour and a short verse
  (KJV) that is shown when the garden is done.
- **Harvest Chase** is the original game, unchanged: 20 moves for the best score.

## Mechanics

- **Swap** — `trySwap(a, b)` is the player's action. A swap that makes no line is
  undone and costs nothing. Otherwise it spends a move and calls `resolveBoard()`.
- **Resolve** — `resolveBoard()` finds the runs, scores them, counts them towards the
  goals, clears them, drops the fruit, refills, and repeats until nothing lines up.
  Each pass is a step: fruit is worth 10 points × the step number.
- **Goals** — `need[type]` is the fruit still to gather; `weeds[r][c]` is the layers
  of weeds on a spot. Weeds belong to the ground and do not move with the fruit.
  Fruit gathered by a chain counts the same as fruit gathered by a swap.
- **Spare moves** — in a garden, every run of four or more adds a move. Moves left at
  the end pay 50 points each.
- **Order at the end of a move** — goals are checked first, so meeting them on the
  last move is a win.
- **Stuck boards** — if no swap can make a line the fruit is shuffled and the player
  is told. Weeds stay where they are.
- **Hint** — `bestMove()` picks the swap that helps the goals most at once. It does
  not look ahead at chains, so a careful player can beat it.

States: `idle` (title card), `running`, `paused`, `won`, `lost`, `complete` (all nine
done) and `over` (end of a Harvest Chase).

## Difficulty

Tuned by playing 60 rounds of each garden with scripted players. "Mixed" takes the
hinted swap half the time and any legal swap the other half.

| Garden | Hinted swaps only | Mixed | Any legal swap |
|---|---|---|---|
| 1 Love | 98% | 100% | 95% |
| 2 Joy | 97% | 87% | 62% |
| 3 Peace | 92% | 82% | 47% |
| 4 Forbearance | 92% | 93% | 20% |
| 5 Kindness | 98% | 82% | 52% |
| 6 Goodness | 72% | 78% | 27% |
| 7 Faithfulness | 70% | 60% | 42% |
| 8 Gentleness | 80% | 82% | 45% |
| 9 Self-Control | 33% | 52% | 13% |

Sixty rounds is a rough measure: expect a few points either way. No people have play-tested the curve.

## Controls

Mouse, finger and pen share one set of pointer events: a press that stays put is a
click on a cell, and one dragged half a cell swaps that fruit with its neighbour. The
keyboard moves a dashed cursor. The full table is in the README.

## Animation

The rules run at once and never wait for the drawing. `trySwap` and `resolveBoard`
queue *phases* (`swap`, `refuse`, `clear`, `fall`, `grow`), each with a copy of the
board as it was, and `draw()` plays them back. The readouts follow the phase being
shown. Presses are ignored until the fruit lands, and the result card waits too.
With "reduce motion" set on the device no phases are queued and the board just updates.

## Layout

- The board is a square sized in CSS as the smaller of the page width and the height
  left over by the rest of the page (`--chrome`), up to 720px. The canvas is resized to
  match in device pixels, so it is sharp; the drawing uses 480×480 logical units.
- A short landscape screen (a phone on its side) puts the board on the left and
  everything else beside it.
- The fruit is drawn with canvas paths instead of emoji: the blueberry emoji is
  missing on older devices, and shapes can be told apart without relying on colour.

## Persistence

| Key | Meaning |
|---|---|
| `match3-best` | best Harvest Chase score (old name kept so nobody loses theirs) |
| `fruit-gardens` | JSON: `open`, the furthest garden open, and `best`, a score per garden |

## Bugs fixed

1. The game did not load when browser storage was blocked.
2. A damaged saved best score became `NaN`, and no score could ever beat it.
3. The right and middle mouse buttons picked up fruit.
4. A swap that made no line gave no sign that it had been refused.
5. A stuck board was reshuffled without telling the player.
6. `reshuffle()` looped for ever on a mix of fruit with no valid arrangement.
7. Holding Space could skip the result card.
8. The board was a fixed 480px: too tall for small windows, and shrunk on phones.

## Test hooks

`setSeed(n)` seeds the fruit, `loadBoard(rows)` loads an exact board (digits are
fruit, `.` is empty), and `autoRefill = false` stops new fruit falling in.
`tests/fruit-of-the-spirit.spec.js` covers the core rules, `tests/gardens.spec.js` the
gardens, saving, controls, feedback and layout, and
`tests/fruit-of-the-spirit.touch.spec.js` plays by touch on an emulated iPhone 13.

## Assumptions

- **Nine gardens**, because the verse names nine.
- **The garden names are places, not prizes.** Finishing one says the garden was
  tended; it never says the player has earned love or joy.
- **Score and best are per garden**, so replaying or picking a garden is fair.
- **Losing costs nothing but the round.** There are no lives to run out of.
- **Spare moves are only in the gardens**, so old Harvest Chase scores stay comparable.
- **Hints are free.** This is a family game, and following them does not win every time.
- **Presses during the fall are ignored**, not queued, as the fruit being aimed at may
  be about to move.
- **Forbearance** follows the wording of the verse already shown in the game.
