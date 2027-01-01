# Light Up: design

## Concept

A logic puzzle about lighting rooms. Light every square, let no lamp shine on
another, and give each numbered stone its count of lamps. There is no clock and no
losing: the only pressure is the wish to waste no lamp and ask for no hint.

The game was four 7×7 puzzles with electric bulbs, no score and nothing saved. The
name, the rules and those four puzzles are kept. The lamps, the verses, eight more
rooms, scoring, hints, undo, saving and high scores are new.

## Files

| File | What it holds |
|---|---|
| `rooms.js` | the twelve rooms: name, verse, board |
| `scores.js` | everything saved in the browser, checked as it is read |
| `solver.js` | the reasoning behind hints; knows nothing of the answer |
| `game.js` | the rules, the scoring and the journey |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `refresh`, `showScreen` and `hideOverlay` in `ui.js`.

## Rooms

| Rooms | Size | "Suppose" steps needed |
|---|---|---|
| 1–4 (the older puzzles) | 7×7 | 0 |
| 5–7 | 8×8 | 0, 1, 3 |
| 8–10 | 9×9 | 2, 4, 8 |
| 11–12 | 10×10 | 9, 13 |

A board is written as its answer, with `o` for a lamp. The new ones were made by a
throwaway script. It scattered stones evenly about the centre, set lamps at random,
numbered every stone, then rubbed out numbers in pairs for as long as `solver.js`
could still finish. `countAnswers` in `tests/helpers.js` works another way and
confirms that every room has exactly one answer. To add a room, add a board to
`rooms.js`; the tests say whether it is sound.

## Mechanics

**Rules.** Squares are numbered along the rows. `mapRoom` works out once which
squares each one sees and which are beside it, and every rule is a short function
over those lists and the sets `lamps` and `marks`. A room is won by the rules, not by
comparing it with the answer.

**Hints.** Wrong lamps and marks are taken away first, all together. If there are
none, `findLamp` reasons from the board to the next lamp:

1. squares seen by a lamp are bare; a stone with all its lamps bars the squares left;
   a stone that needs every square left gets them; a dark square that only one
   square could light gets a lamp there;
2. when those run out, it supposes each open square both ways and keeps the shortest
   line of thought that fails.

The lamp is set for good, drawn in purple, with the marks found on the way and the
last reason. The stone or square it rests on is ringed. Undo cannot go back past it.

**Scoring.** 100 for each lamp the room needs, half of it for care. Each lamp set
over the fewest takes 10 from care, and each hint takes 100 from the whole. A room
needs at least as many hints as lamps if nothing else is done, so hints alone pay 0.

**States.** `menu`, `playing`, `cleared` (the card between rooms) and `over`, with
`won` for the last room. `underway` says whether there is a journey to go on with.

**Pointer.** A press acts when it is let go on the square it began on, so a slip can
be taken back by sliding off. A finger held for `HOLD_MS` sets a mark instead. A
second finger cancels the press.

## Screen

The board is the largest square its grid row leaves free (`container-type: size`),
so no script sizes it. In a short, wide window the figures and tools move beside it.
A `ResizeObserver` gives the canvas real device pixels. Every state is told by shape
as well as colour. The card after a room waits a moment, so that the lit room is
seen, and cannot be pressed until it shows.

## Saves

| Key | Value |
|---|---|
| `lightup-bests` | the most each room has paid |
| `lightup-reached` | how many rooms are open |
| `lightup-journey` | `{ room, score, placed, hints, lamps, marks, fixed }` |
| `lightup-scores` | the top five: `[{ name, score, room }]` |
| `lightup-name` | the last name used |

If the browser blocks storage they last as long as the page. Squares in a save that
are not floor are dropped, and a score higher than the rooms before it could have
paid is refused. A top five score nobody signs, or a journey dropped for a new one,
is kept under the last name used.

## Bugs fixed

- `Ctrl`+`R` cleared the board as well as reloading the page.
- `R` on the title screen started a game behind it.
- The solved board was covered at once by the panel that praised it.
- A press that slid to another square still changed one of them.
- The canvas was a fixed 464 pixels: blurred on phones, small on desktops.
- The board could not be played with a keyboard or a screen reader.
- Nothing said why a fully lit board was not yet solved.

## Assumptions

1. **The name stays, without "(Akari)".** "Light Up" is a plain description. "Akari"
   is the name the publisher Nikoli uses for its own puzzles, so it is left out.
2. **Bulbs became oil lamps.** The site prefers a Bible theme, and Matthew 5:15 is
   about this very thing. No rule changed.
3. **The boards are made up.** They are not plans of the places. The verses are from
   the King James Version, some shortened.
4. **Trying a lamp out is allowed but not free.** Marks are the free way to think.
5. **There is no clock.** A perfect journey is therefore possible, and equal scores
   keep the older one ahead.
6. **Starting from a later room can reach the high scores.** It means fewer rooms to
   score in, so it is no advantage.
7. **The branch is `light-up-polish`.** `light-up` was taken by the merged branch
   that first added the game.
