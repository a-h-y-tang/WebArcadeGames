# Calcudoku: design

## Concept

A number puzzle with sums in it. Each row and column holds every number from 1 to the
size of the board once, and the numbers in each outlined cage make the figure printed
in its corner by adding, taking away, multiplying or dividing. There is no clock and no
losing: the only pressure is the wish to write each number once and ask for no hint.

The game was one 4×4 puzzle with no score and nothing saved. The name, the rules and
that puzzle, which is now the first board, are kept. Eleven more boards, the verses,
pencil notes, undo, hints that explain, scoring, saving and high scores are new.

## Files

| File | What it holds |
|---|---|
| `boards.js` | the twelve boards: name, verse, cages and clues |
| `scores.js` | everything saved in the browser, checked as it is read |
| `solver.js` | the reasoning behind hints; is never told the answer |
| `game.js` | the rules, the scoring and the journey |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, number pad, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `refresh`, `showScreen` and `hideOverlay` in `ui.js`. The shape is that
of [Futoshiki](../Futoshiki/DESIGN.md), its sister puzzle. Each game here stands alone
in its folder, so the two share no code.

## Boards

| Boards | Size | Sets needed | "Suppose" steps needed |
|---|---|---|---|
| 1 (the older puzzle), 2–3 | 4×4 | 0, 0, 2 | 0 |
| 4–7 | 5×5 | 0, 1, 2, 3 | 0 |
| 8–12 | 6×6 | 0, 1, 2, 4, 5 | 0, 0, 0, 0, 2 |

A board is written as rows of letters, one letter to a cage, and a list of clues such
as `a2/` or `f12x`. The new ones were made by a throwaway script. It cut a random
answer into cages of one to four squares, gave each a sign and the number it makes,
and kept those that `solver.js` could finish and that use all four signs. The answers
are not stored: `solver.js` works them out as a board is loaded. `countAnswers` in
`tests/helpers.js` works another way and confirms that every board has exactly one. To
add a board, add it to `boards.js`; the tests say whether it is sound.

## Mechanics

**Rules.** `mapBoard` turns a board into `lines` (rows, then columns), `peers` (the
squares sharing a line), `cages` and `cageOf`. `+` and `×` cages have two to four
squares, `−` and `÷` cages two, in either order. A cage of one square is the number in
its corner. A board is won by the rules, not by comparing it with the answer. Only a
mistake that can already be seen is shown: a repeated number, or a full cage that does
not make its figure. Nothing is ever refused.

**Help in words.** The line under the board says what the chosen cage asks, or what is
wrong.

**Notes.** Small numbers a player is thinking of. Writing a number rubs it out of the
notes in its row and column.

**Hints.** Wrong numbers are taken away first, all together. If there are none,
`findNumber` reasons from the board to one more number:

1. a square is left with only one number, once those in its row and column are taken
   away and every way of making its cage is tried; or a line has only one place for a
   number;
2. when that runs out, a set of squares in a line that can hold only as many numbers
   as there are squares takes those numbers from the rest of the line;
3. and then a number is supposed in a square and struck out if it cannot come right.

The number is set for good, in purple, and the reason is given in words. They name
everything that looks open but is not, and whether a cage or longer reasoning shuts it. Undo cannot
go back past it.

**Scoring.** 100 for each square, half of it for care. Each number written over the
fewest takes 10 from care, and each hint takes 100 from the whole. Hints alone
therefore pay 0.

**States.** `menu`, `playing`, `cleared` (the card between boards) and `over`, with
`won` for the last board. `underway` says whether there is a journey to go on with.

## Controls

| Key | Mouse or touch | Action |
|---|---|---|
| Arrows | click or tap | choose a square |
| `1` to `6` | number pad | write a number, or a note with `Shift` or Notes on |
| `Backspace`, `Delete`, `0` | Erase | empty the square |
| `N`, `U`, `H`, `R`, `Esc` | Notes, Undo, Hint, Restart, Menu | |

## Screen

The board is the largest square its grid row leaves free (`container-type: size`), so
no script sizes it. In a short, wide window the figures, number pad and tools move
beside it. A `ResizeObserver` gives the canvas real device pixels. Mistakes are told by
shape as well as colour. The line under the board has room for the longest hint, so the
board keeps its size as hints come and go, in any window at least 320 pixels each way. The card after a board waits a moment, so that
the finished board is seen, and cannot be pressed until it shows.

## Saves

| Key | Value |
|---|---|
| `calcudoku-bests` | the most each board has paid |
| `calcudoku-reached` | how many boards are open |
| `calcudoku-journey` | `{ board, score, written, hints, numbers, notes, fixed }` |
| `calcudoku-scores` | the top five: `[{ name, score, board }]` |
| `calcudoku-name` | the last name used |

A tab that sees the journey change in another goes back to its menu and takes the
journey from there, so an old tab cannot write over newer play or score it twice.

If the browser blocks storage they last as long as the page. Numbers in a save that
the board cannot hold are dropped, and a score higher than the boards before it could
have paid is refused. A top five score nobody signs, or a journey dropped for a new
one, is kept under the last name used.

## Bugs fixed

- `Ctrl`+`1` to `4`, which change browser tab, also wrote a number.
- `R` wiped the board at once, with no way back.
- The solved board was covered at once by the panel that praised it.
- A click on the finished board, or a key pressed a moment late, threw it away for a
  new game.
- The canvas was a fixed 336 pixels: blurred on phones, small on desktops. Its cage
  lines were cut in half at the edge.
- Nothing said why a square was red, or what a clue meant once the menu had gone.
- Nothing on the board could be read by a screen reader. Now each square is spoken with
  its number or notes, its clue, and the other squares of its cage.

## Assumptions

1. **The name stays.** "Calcudoku" is the common name of this puzzle. Another name for
   it is a trademark, so the game's pages no longer mention that one.
2. **The puzzle itself is not themed.** The site allows this for number puzzles. Each
   board has a verse about numbers and measures instead, from the King James Version,
   some shortened.
3. **A printed number is still written by the player.** That is how the first version
   played.
4. **Trying a number out is allowed but not free.** Notes are the free way to think.
5. **There is no clock.** A perfect journey is therefore possible, and equal scores
   keep the older one ahead.
6. **Starting from a later board can reach the high scores.** It means fewer boards to
   score in, so it is no advantage.
7. **The branch is `calcudoku-polish`.** `calcudoku` was taken by the merged branch
   that first added the game.
