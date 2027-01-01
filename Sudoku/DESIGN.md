# Sudoku: design

## Concept

The classic number puzzle on a 9×9 board: every row, every column and every 3×3 box
holds each of the numbers 1 to 9 once.

The rules, the three grades, the clock, the red marks on repeated numbers and the
original keys are kept. What is new is twelve puzzles graded by the reasoning they
need, pencil notes, undo, hints that explain, saving, scoring and a named top five.

## Files

| File | What it holds |
|---|---|
| `puzzles.js` | the grades, and the twelve puzzles with their verses |
| `scores.js` | everything saved in the browser, checked as it is read |
| `solver.js` | the reasoning behind hints; is never told the answer |
| `game.js` | the rules, the moves and the scoring |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, number pad, clock, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `refresh`, `showScreen` and `hideOverlay` in `ui.js`.

## Puzzles

| Puzzles | Given | Reasoning needed |
|---|---|---|
| Easy 1–4 | 42, 40, 38, 36 | the last place for a number, or the last number for a square |
| Medium 1–4 | 32, 30, 30, 28 | also numbers *locked* into the line where two groups cross |
| Hard 1–4 | 28, 26, 26, 25 | also *sets*: two or three squares that share as many numbers |

A throwaway script made them. It filled a board at random, then rubbed out numbers in
opposite pairs for as long as `solver.js` could finish at the wanted grade. As
`solver.js` never guesses, a puzzle it finishes has one answer; `countAnswers` in
`tests/helpers.js` confirms that another way. To add a puzzle, add it to
`puzzles.js`; the tests say whether it is sound and belongs to its grade.

**Every new game is laid out afresh.** `rearrange` swaps the numbers with each other,
the rows and columns within their bands, and the bands themselves, and may turn the
board on its side. None of this changes the reasoning needed or the number of answers,
so a puzzle can be played again without its answer being remembered.

## Mechanics

**Rules.** The puzzle is won when the board is full and nothing is repeated. Only a
mistake that can already be seen, a repeated number, is marked.

**Notes.** Small numbers a player is thinking of. Writing a number rubs it out of the
notes in its row, column and box.

**Hints.** Wrong numbers are taken away first, all together. If there are none,
`findNumber` reasons to one more number, trying the last place, then the last number,
then locked numbers, then sets. It remembers which narrowing struck out which number,
so the hint names those the last deduction rests on, up to two of them. The number is
set for good, in purple. Undo cannot go back past a hint.

**Clock.** One tick a second while a puzzle is played and the page can be seen.

**Scoring.** A grade is worth 1000, 2000 or 3000. Speed adds up to half as much
again, falling evenly to nothing at 20, 40 or 60 minutes. Each number written over the
fewest takes 10, and each hint a tenth of the grade. A puzzle never pays less than 0,
which is what hints alone pay.

**States.** `menu`, `playing` and `solved`.

## Screen

The board is the largest square its grid row leaves free (`container-type: size`), so
no script sizes it. In a short, wide window everything else moves beside it. A
`ResizeObserver` gives the canvas real device pixels. Mistakes are told by shape as
well as colour. The card after a puzzle waits a moment, so that the finished board is
seen, and cannot be pressed until it shows.

## Saves

| Key | Value |
|---|---|
| `sudoku-games` | for each puzzle begun, `{ givens, numbers, notes, fixed, written, hints, elapsed }` |
| `sudoku-level` | the puzzle last played |
| `sudoku-bests` | the most each puzzle has paid |
| `sudoku-scores` | the top five: `[{ name, score, level, time }]` |
| `sudoku-name` | the last name used |

If the browser blocks storage they last as long as the page. A saved layout that
`solver.js` cannot finish is refused, and numbers it cannot hold are dropped. A top
five score nobody signs is kept under the last name used.

## Bugs fixed

- The grades were not what they said. One "easy" puzzle needed locked numbers, one
  "hard" puzzle needed less than that, and the other "hard" one could not be finished
  by ordinary reasoning at all.
- `Ctrl`+`1` to `9`, which change browser tab, also wrote a number.
- Pressing a grade or New Game by mistake wiped the board, and nothing was
  saved. Each puzzle now keeps its place, and New game asks for a second press.
- The clock ran on while the page was hidden.
- The solved board was covered at once by its own success panel.
- The canvas was a fixed 504 pixels: blurred on phones, small on desktops.
- Nothing on the board could be read by a screen reader.

## Assumptions

1. **The name stays.** "Sudoku" is the ordinary name of this puzzle in English. (It is
   a trademark in Japan only.)
2. **The six old puzzles are replaced.** At least two were well-known published grids:
   the example in Wikipedia's article, and one by Arto Inkala. The source of the
   others is not recorded, so none is kept.
3. **The puzzle itself is not themed.** The site allows this for logic puzzles. A
   finished puzzle shows a verse from the King James Version, some shortened.
4. **All twelve puzzles are open from the start,** as all three grades were before.
5. **One high score list serves all the grades.** Harder puzzles pay more.
6. **The branch is `sudoku-polish`.** `sudoku` was taken by the merged branch that
   first added the game.
