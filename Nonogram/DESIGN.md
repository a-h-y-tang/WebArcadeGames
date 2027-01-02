# Nonogram: design

## Concept

A nonogram hides a picture on a grid and gives the lengths of the runs of filled
squares in every row and column. From those alone the player works out the picture.
Each one comes from Scripture and is shown with its verse when it is found. It is
pure deduction: no clock, no chance and no losing.

The game had twelve pictures and a tick for each one solved. The name, the rules and
those pictures are kept (but see Harp under "Bugs fixed"). Six more pictures, points,
hints, undo, saved boards and high scores are new.

## Files

| File | What it holds |
|---|---|
| `pictures.js` | the eighteen pictures: name, verse, rows |
| `scores.js` | everything saved in the browser, checked as it is read |
| `solver.js` | clues, and the reasoning behind hints |
| `game.js` | the rules, the scoring and the journey |
| `draw.js` | the board and the small pictures; reads state, never changes it |
| `ui.js` | figures, menus, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `refresh`, `showScreen` and `hideOverlay` in `ui.js`.

## Pictures

| # | Picture | Size | Reference |
|---|---|---|---|
| 1 | Lamp | 5×5 | Psalm 119:105 |
| 2 | Cross | 5×5 | 1 Corinthians 1:18 |
| 3 | Star | 5×5 | Matthew 2:10 |
| 4 | Fish | 10×10 | Matthew 4:19 |
| 5 | Dove | 10×10 | Genesis 8:11 |
| 6 | New Heart | 10×10 | Ezekiel 36:26 |
| 7 | Crown | 10×10 | 2 Timothy 4:8 |
| 8 | Harp | 10×10 | Psalm 33:2 |
| 9 | Lost Sheep | 10×10 | Luke 15:6 |
| 10 | Anchor | 10×10 | Hebrews 6:19 |
| 11 | Tree (new) | 10×10 | Psalm 1:3 |
| 12 | Ship (new) | 10×10 | Mark 4:39 |
| 13 | Tables of Stone (new) | 10×10 | Exodus 31:18 |
| 14 | Grapes (new) | 10×10 | John 15:5 |
| 15 | The Ark | 15×15 | Genesis 6:14 |
| 16 | City on a Hill (new) | 15×15 | Matthew 5:14 |
| 17 | Candlestick (new) | 15×15 | Exodus 25:31 |
| 18 | Rainbow | 15×15 | Genesis 9:13 |

To add one, add its rows to `pictures.js`. The tests say whether it is sound: a
separate counting solver (`tests/clue-solver.js`) proves that it has one answer, and
the hints must be able to finish it.

## Mechanics

**Board.** Squares are numbered along the rows and are `EMPTY`, `FILLED` or
`CROSSED`. A picture is found when the filled squares give every clue. That is the
rule of the puzzle, not a comparison with the picture.

**Strokes.** Filling and crossing are both strokes. What the first square becomes,
every square like it becomes as the stroke passes, so a fill never runs over a ✕. A
stroke keeps to the row or column it set out along, and undo takes it back whole.

**Hints.** Wrong squares are emptied first, all together. If there are none,
`findLine` looks at every row and column by itself. `proveLine` lays the clue's runs
in every way that fits what is known, and a square that is the same in all of them is
settled. The line that settles most is used, its squares are ringed, and the status
line names it. `proveLine` sees only the clue and the board, never the picture.

**Scoring.** A picture is worth 10 a filled square. Squares filled by a hint pay
nothing and the hint costs 10 more, so hints alone pay 0. A wrong square costs 10 each
time it is filled, up to half. Undo and restart are free, but take no slip or hint
back.

**Journey.** `paid` holds what each picture has paid, or null, and the score is its
sum. `boards` holds the boards left part done, so changing picture loses nothing.

**States.** `menu`, `playing`, `cleared` (the card after a picture) and `over`, with
`won` when all are found. `underway` says whether there is a journey to go on with.

**Pointer.** A mouse paints from the moment it is pressed. A finger waits: lifted, it
fills one square; moved to another square, it paints; held for `HOLD_MS`, it crosses.
It must go `SLIDE` pixels before it counts as moving, because a square can be only 17
pixels wide on a small phone. A second finger cancels the press.

## Screen

The canvas is the board and the room its clues need, measured in squares. CSS gives it
the largest size that fits (`container-type: size`), so no script sizes it. In a
short, wide window the figures and tools move beside it. A `ResizeObserver` gives it
real device pixels. The row and column under the mouse or the keyboard's square are
lit, as their clues can be fifteen squares away.

## Saves

| Key | Value |
|---|---|
| `nonogram.solved` | names of the pictures found, as the first version kept them |
| `nonogram.bests` | the most each picture has paid, by name |
| `nonogram.journey` | `{ picture, paid, boards: { n: { cells, given, slips, hints } } }` |
| `nonogram.scores` | the top five: `[{ name, score, found }]` |
| `nonogram.name` | the last name used |

If the browser blocks storage they last as long as the page. A board that does not fit
its picture is dropped, and so are points no picture could have paid. A top five score
nobody signs is kept under the last name used.

## Bugs fixed

- The README promised that no picture needed a guess, but Harp did: sixteen of its
  squares could not be settled line by line. It now has a solid top and a foot.
- `Ctrl`+`R` emptied the board as well as reloading, and `R`, `N` and `P` on the title
  screen started a game behind it.
- Changing picture, or reloading the page, threw away the board.
- The found picture was covered at once by the panel that praised it.
- The name of each hidden picture was shown before it was solved.
- A quick slip off the line of a drag painted squares in the next row.
- On a phone a run could not be painted, and the board was blurred.

## Assumptions

1. **The name stays.** "Nonogram" is the common word for this kind of puzzle. The
   trademarked names for it are not used.
2. **The verses are now from the King James Version**, some shortened. They were from a
   modern translation that is under copyright.
3. **Names are kept back until a picture is found.** The game calls them hidden, and
   the name gave the answer away. Pictures already found keep their names.
4. **The count of mistakes stays**, as the older game had it. It can be used to test a
   guess, which is why a wrong square costs points.
5. **Starting a journey at a later picture is allowed.** The earlier ones are still
   there to be found, so it gives no advantage.
6. **There is no clock.** Equal scores keep the older one ahead.
7. **The branch is `nonogram-eighteen-pictures`.** `nonogram` and `nonogram-polish`
   were taken by the merged branches that came before.
