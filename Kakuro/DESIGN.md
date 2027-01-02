# Kakuro: design

## Concept

A crossword of sums. Each run of white squares adds up to the sum printed before it and
holds no number twice. There is no losing: a clock keeps your fastest time for each
board, but the score is for care and for doing without hints.

The game was three puzzles and a fastest time for each. The name, the rules, those
puzzles, the clock and the times already saved are kept. Nine more boards, the verses,
notes, undo, hints that explain, scoring, the saved journey and the high scores are new.

## Files

| File | What it holds |
|---|---|
| `boards.js` | the twelve boards, and how one is read into runs and sums |
| `scores.js` | everything saved in the browser, checked as it is read |
| `solver.js` | the reasoning behind hints; is never told the answer |
| `game.js` | the rules, the scoring, the clock and the journey |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, number pad, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `refresh`, `showScreen` and `hideOverlay` in `ui.js`.

## Boards

| Boards | Size | White squares | Squares a hint must look further for |
|---|---|---|---|
| 1–3 (the older puzzles) | 5×5, 6×6, 7×7 | 10, 18, 28 | 1, 0, 4 |
| 4–5 | 6×6 | 17, 19 | 2, 4 |
| 6–8 | 7×7 | 26, 28, 28 | 3, 4, 7 |
| 9–12 | 8×8 | 35, 37, 35, 38 | 5, 6, 8, 9 |

A board is written as its answer, and the sums are worked out from that, so a sum can
never be wrong. The new boards were made by a throwaway script. It blacked out cells in
pairs, one opposite the other, filled the rest at random, and then changed one number
at a time until `solver.js` could finish the board. `countAnswers` in `tests/helpers.js`
works another way and confirms that each has exactly one answer. To add a board, add it
to `boards.js`; the tests say whether it is sound. Boards stop at 8×8 so that a square is
still big enough for a finger on a small phone.

## Mechanics

**Rules.** `readBoard` gives the white `squares`, the `runs`, the run that each square
is in `across` and `down`, and its `peers` (the others in both). A board is won by the
rules, not by comparing it with the answer. Only a mistake that can already be seen is
shown.

**Hints.** Wrong numbers are taken away first, all together. If there are none,
`findNumber` reasons from the board to one more number. `waysIn` finds what each square
of a run can hold in at least one way of making its sum. It follows the sets of numbers
that the first squares can use up between them, and not every order of them, so a long
run is no slower than a short one.

1. A square is settled if what its two runs leave has only one number in common.
2. If no square is, what each run leaves is passed on to the runs that cross it, round
   the board, until one is. Every board gives way to this; none needs a guess.

The number is set for good, in purple, and the reason is given in words. Undo cannot go
back past it.

**Scoring.** 100 for each white square, half of it for care. Each number written over
the fewest takes 10 from care, and each hint takes 100 from the whole. Hints alone
therefore pay 0.

**Clock.** It goes only while a board is being played and its tab is in view. A time is
kept if no hint was used. Restart does not set it back.

**States.** `menu`, `playing`, `cleared` (the card between boards) and `over`, with
`won` for the last board. `underway` says whether there is a journey to go on with.

## Screen

The board is the largest square its grid row leaves free (`container-type: size`), so
no script sizes it. In a short, wide window the figures, number pad and tools move
beside it; so they do in a split screen that is nearly square. A `ResizeObserver` gives the canvas real device pixels. The line under the
board has room for the longest hint, so the board never changes size. Mistakes are told
by shape as well as colour. The card after a board waits a moment, so that the finished
board is seen, and cannot be pressed until it shows.

`#live` tells a screen reader the chosen square and what the line under the board says,
so that nothing is read twice. The squares are reached with the arrow keys; they cannot
be felt for by touch with a phone's screen reader.

## Saves

| Key | Value |
|---|---|
| `kakuro-best` | the fastest time for each board, in seconds; the key the older game used |
| `kakuro-points` | the most each board has paid |
| `kakuro-reached` | how many boards are open |
| `kakuro-journey` | `{ board, score, written, hints, elapsed, numbers, notes, fixed }` |
| `kakuro-scores` | the top five: `[{ name, score, board }]` |
| `kakuro-name` | the last name used |

If the browser blocks storage they last as long as the page. Numbers in a save that the
board cannot hold are dropped, and a score higher than the boards before it could have
paid is refused. A top five score nobody signs, or a journey dropped for a new one, is
kept under the last name used.

A browser may drop a page that is out of sight without a word, so everything is saved as
it is hidden. A score still waiting for its name goes on the list then, and is replaced
when it is signed. A journey changed in another tab is taken up from there.

A button that would drop a board with numbers or notes on it asks to be pressed twice.

## Bugs fixed

- `Ctrl`+`1` to `9`, which change browser tab, also wrote a number.
- Restart, and Next Puzzle beside it, threw the board away with no way back.
- The solved board was covered at once by the panel that praised it.
- The clock lost time whenever the page drew fewer than ten frames a second.
- The canvas was a fixed 54 pixels a square: blurred on phones, small on desktops.
- The white squares were dark blue, hard to tell from the black ones.
- If the browser refused storage, finishing a board stopped with an error.
- Nothing on the board could be read by a screen reader.

## Assumptions

1. **The name stays.** "Kakuro" is the common name of this puzzle, used by many
   publishers.
2. **The puzzle itself is not themed.** The site allows this for number puzzles. Each
   board has a verse instead, from the King James Version, some shortened.
3. **The older puzzles stay first and are never locked**, as all three could always be
   chosen. Their saved times still belong to them.
4. **`N` now turns notes on**, as in the site's other number puzzles. It was Next
   Puzzle; boards are now chosen from the menu.
5. **Time does not score.** A perfect journey is therefore possible, and equal scores
   keep the older one ahead.
6. **Starting from a later board can reach the high scores.** It means fewer boards to
   score in, so it is no advantage.
7. **The branch is `kakuro-polish`.** `kakuro` was taken by the merged branch that first
   added the game.
