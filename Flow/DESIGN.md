# Streams in the Desert: design

## Concept

A path-drawing logic puzzle: join every pair, cross nothing, fill the board. There
is no clock and no losing. The only pressure is the wish to do it in few strokes and
without hints.

The game was Flow: three boards, no score, a fixed 480-pixel canvas. The rules are
the same. The theme, the boards, scoring, hints, undo, saving and high scores are
new. The folder, the catalogue id and the `flow-` storage keys keep the old name, so
links and saved bests still work.

## Files

| File | What it holds |
|---|---|
| `places.js` | the twelve places: name, verse, board |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules, the scoring and the journey |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `refresh`, `showScreen` and `hideOverlay` in `ui.js`.

## Boards

A board is written as its answer: capitals are springs, small letters the stream
between them. The first is 5×5 and the last two are 9×9.

They were made by a throwaway script, which split a grid into streams at random and
kept only boards with exactly one answer. `countAnswers` in `tests/helpers.js` counts
the answers knowing only the springs, and the tests run it on every board. It was
checked against a brute-force count on 400 small random boards. To add a place, add a
board to `places.js`; the tests say whether it is sound.

## Mechanics

**Strokes.** A stroke is one press, drag and release. It counts only if it changed
something. `before` holds the streams as they were when it began. Each step works
out the cuts again from `before`, which is how drawing back mends a cut stream.

**Dragging.** Browsers report only some of the squares a fast drag crosses, so
`ui.js` walks the line between reports, four samples a square. `dragTo` goes round a
corner the pointer cut, over dry ground if it can.

**Hints.** A hint lays the first stream, in reading order, that is not right yet. It
is fixed from then on, and undo cannot go back past it.

**Scoring.** A place pays for the streams the player drew: 10 a square, plus 50 a
stream less 10 for each stroke over one a stream, never below zero. A hint takes away
everything its stream could have paid, so a place done by hints alone pays nothing.

**States.** `menu`, `playing`, `cleared` (the card between places) and `over`, with
`won` for the last place. `underway` says whether there is a journey to go on with.

## Screen

The board is the largest square its grid row leaves free (`container-type: size`),
so no script sizes it. In a short, wide window the figures and tools move beside it.
A `ResizeObserver` gives the canvas real device pixels.

## Saves

| Key | Value |
|---|---|
| `flow-best-<n>` | fewest strokes at a place, without hints |
| `flow-reached` | how many places are open |
| `flow-journey` | `{ place, score, moves, hinted, paths }` |
| `flow-scores` | the top five: `[{ name, score, place }]` |
| `flow-name` | the last name used |

If the browser blocks storage they last as long as the page. Saved streams are drawn
again through the rules, so a damaged save cannot break the board, and a score higher
than the places before it could have paid is refused. A top five score nobody signs,
or a journey dropped for a new one, is kept under the last name used.

## Bugs fixed

- A fast drag skipped squares, and the stream stopped following.
- The first board had three answers.
- Clicks missed when the canvas was drawn at any size but 480 pixels.
- `Ctrl`+`R` reset the board as well as reloading the page.
- A cut stream stayed cut when the stroke that cut it drew back.
- Touching a spring without drawing counted as a move.
- A cancelled touch left the game drawing, and a second finger moved the stream.
- The game did not start when the browser blocked storage.

## Assumptions

1. **All three old boards were replaced.** One had three answers and two were nearly
   all straight lines. The new first three have as many pairs as the old, so a saved
   "fewest strokes" still means the same.
2. **Strokes survive Restart.** It used to set them to zero, which would now be a way
   round the scoring.
3. **There is no clock.** A perfect journey is therefore possible, and equal scores
   keep the older one ahead.
4. **Starting from a later place is allowed to reach the high scores.** It means
   fewer places to score in, so it is no advantage.
5. **The place names are in the order of the journey, not of a map.** The boards are
   made up; the verses are from the King James Version, some shortened.
