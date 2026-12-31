# Futoshiki: design

## Concept

A number puzzle. Each row and column holds every number from 1 to the size of the
board once, and each sign between two squares points at the smaller of them. There is
no clock and no losing: the only pressure is the wish to write each number once and
ask for no hint.

The game was four 5×5 puzzles with no score and nothing saved. The name, the rules
and those four puzzles are kept. The verses, eight larger boards, pencil notes,
undo, hints that explain, scoring, saving and high scores are new.

## Files

| File | What it holds |
|---|---|
| `boards.js` | the twelve boards: name, verse, squares and signs |
| `scores.js` | everything saved in the browser, checked as it is read |
| `solver.js` | the reasoning behind hints; is never told the answer |
| `game.js` | the rules, the scoring and the journey |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, number pad, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `refresh`, `showScreen` and `hideOverlay` in `ui.js`.

## Boards

| Boards | Size | Sets needed | "Suppose" steps needed |
|---|---|---|---|
| 1–4 (the older puzzles) | 5×5 | 0 | 0 |
| 5–8 | 6×6 | 0, 1, 2, 2 | 0, 0, 0, 2 |
| 9–12 | 7×7 | 0, 1, 3, 5 | 0, 1, 0, 2 |

A board is written as text, with its signs between the squares. The new ones were made
by a throwaway script. It filled a square at random with every sign showing, then
rubbed out signs and numbers in pairs, one opposite the other, for as long as
`solver.js` could still finish. The answers are not stored: `solver.js` works them out
as a board is loaded. `countAnswers` in `tests/helpers.js` works another way and
confirms that every board has exactly one. To add a board, add it to `boards.js`; the
tests say whether it is sound.

## Mechanics

**Rules.** `mapBoard` turns a board into `lines` (rows, then columns), `peers` (the
squares sharing a line) and `less` (each sign as a pair, the smaller first). A board
is won by the rules, not by comparing it with the answer. Only a mistake that can
already be seen is shown: a repeated number, or a sign between two numbers that is not
true.

**Notes.** Small numbers a player is thinking of. Writing a number rubs it out of the
notes in its row and column.

**Hints.** Wrong numbers are taken away first, all together. If there are none,
`findNumber` reasons from the board to one more number:

1. a square is left with only one number, once those in its row and column are taken
   away and the signs are followed; or a line has only one place for a number;
2. when that runs out, a set of squares in a line that can hold only as many numbers
   as there are squares takes those numbers from the rest of the line;
3. and then a number is supposed in a square and struck out if it cannot come right.

The number is set for good, in purple, and the reason is given in words. Undo cannot
go back past it.

**Scoring.** 100 for each empty square, half of it for care. Each number written over
the fewest takes 10 from care, and each hint takes 100 from the whole. Hints alone
therefore pay 0.

**States.** `menu`, `playing`, `cleared` (the card between boards) and `over`, with
`won` for the last board. `underway` says whether there is a journey to go on with.

## Screen

The board is the largest square its grid row leaves free (`container-type: size`), so
no script sizes it. In a short, wide window the figures, number pad and tools move
beside it. A `ResizeObserver` gives the canvas real device pixels. A square answers to
half of the gap around it, so nothing is lost between them on a phone. Mistakes are
told by shape as well as colour. The card after a board waits a moment, so that the
finished board is seen, and cannot be pressed until it shows.

## Saves

| Key | Value |
|---|---|
| `futoshiki-bests` | the most each board has paid |
| `futoshiki-reached` | how many boards are open |
| `futoshiki-journey` | `{ board, score, written, hints, numbers, notes, fixed }` |
| `futoshiki-scores` | the top five: `[{ name, score, board }]` |
| `futoshiki-name` | the last name used |

If the browser blocks storage they last as long as the page. Numbers in a save that
the board cannot hold are dropped, and a score higher than the boards before it could
have paid is refused. A top five score nobody signs, or a journey dropped for a new
one, is kept under the last name used.

## Bugs fixed

- `Ctrl`+`1` to `5`, which change browser tab, also wrote a number.
- The solved board was covered at once by the panel that praised it.
- Hints chose a square at random and gave no reason. They filled squares beside a
  mistake and left the mistake alone, so a board could be full and never solved.
- The canvas was a fixed 480 pixels: blurred on phones, small on desktops.
- A tap between two squares was lost.
- Choosing another difficulty by mistake wiped the board.
- Nothing on the board could be read by a screen reader.

## Assumptions

1. **The name stays.** "Futoshiki" is the ordinary Japanese word for an inequality and
   the common name of this puzzle.
2. **The puzzle itself is not themed.** The site allows this for logic puzzles. Each
   board has a verse about the small and the great instead, from the King James
   Version, some shortened.
3. **Difficulty buttons became a journey.** The four old boards come first, in their
   old order. Any board reached can be chosen from the menu.
4. **Trying a number out is allowed but not free.** Notes are the free way to think.
5. **There is no clock.** A perfect journey is therefore possible, and equal scores
   keep the older one ahead.
6. **Starting from a later board can reach the high scores.** It means fewer boards to
   score in, so it is no advantage.
7. **The branch is `futoshiki-polish`.** `futoshiki` was taken by the merged branch
   that first added the game.
