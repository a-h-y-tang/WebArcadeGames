# Lamp unto My Feet — Design

A light-routing puzzle on Psalm 119:105. The code keeps the genre's names: the
`emitter` is the great lamp, the `beam` its light, a `target` is a clay lamp to be
lit and a `mine` is a dark pit.

## Concept

One lamp shines one ray across a 10 × 8 board, and at first it goes nowhere
useful. The puzzle is which mirrors to turn so that it passes through every clay
lamp at once without reaching a pit. Nothing has to be done quickly: what counts
is the number of turns, against a par that is proven to be the fewest.

## Mechanics

### The board

| Cell | Map char | Behaviour |
|---|---|---|
| Empty | `.` | Light passes |
| Wall | `#` | Light stops at its edge |
| Great lamp | `>` `<` `^` `v` | Shines one ray that way; light coming back to it stops |
| Mirror | `/` `\` | Turns the light 90°; the player flips it between the two diagonals |
| Fixed mirror | `(` `)` | The same, but cannot be turned |
| Splitter | `A` `B` | Turns the light aside *and* lets it through. Can be turned |
| Clay lamp | `T` | Lit while light passes through it |
| Dark pit | `*` | Swallows the light. The board is not solved while any light reaches one |

### Beam tracing

`traceBeam()` walks the beam cell by cell from the emitter. Directions are
indices into `DIRS` (0 = East, 1 = South, 2 = West, 3 = North), and each mirror
orientation is a lookup table over those indices:

```
'/'  : E→N  S→W  W→S  N→E
'\'  : E→S  S→E  W→N  N→W
```

Splitters push a second beam onto a stack and carry on, so a board can hold
several live beams. Two details keep the trace honest:

- **Loop guard.** A set of `(cell, direction)` keys is filled as the walk goes.
  Four mirrors can form a closed circuit, and re-entering a cell travelling the
  same way means the beam has started repeating — the walk stops there instead
  of looping forever.
- **Purity.** Tracing never writes to the board, so the solver and the tests can try
  every setting on a copy and trace each one.

Collinear cells are merged into one segment, so the renderer draws a handful of
long rays rather than one stub per cell — no seams where the round caps overlap.

### Levels

Boards 1 to 8 are the original ones, unchanged, so old best results still hold.
Boards 9 to 16 were found by a search over random boards, which kept only those
where:

- there is one solution, apart from devices the light never meets,
- no lamp is lit by the ray before it has been turned,
- about one wrong setting in eight comes within a lamp of solving it, so there are
  false trails but not a flood of them.

The tests brute-force every board: it can be solved, it does not start solved, and
its par is exact.

### Hints

`fewestTurns(board)` tries every set of devices, smallest first, from the board as
it stands, so a hint is always on a shortest way. No board has more than ten
devices, so this takes milliseconds. A second press before turning costs nothing.

### Journeys, points and high scores

A journey is all sixteen boards in order. `boardPoints()` gives 100 a board, less
10 a turn over par and 20 a hint, with a floor of 10. On a journey, Reset keeps the
turns already used; otherwise every board could be tried freely and then scored as
perfect. A solved board cannot be reset, so it scores once.

The list holds five scores, ranked by points, then time, then age. Time is counted
only while a board is in play, and shown only at the end.

A score that makes the list asks for a name. The journey stays saved, marked
`over`, until the name is in, so closing the page at the form does not lose it.

### Screens

`state` is `title`, `playing`, `solved` or `complete`. One card (`showPanel()`)
serves as title, solved board, board list, name form and high scores. While it is
up, everything behind it is `inert`.

## Controls

| Input | Action |
|---|---|
| Click, right-click or tap a device | Turn it |
| Arrow keys, then Space or Enter | Move the cursor, turn the device under it |
| `H` / `R` / `N` / `Esc` | Hint / reset / next board / menu |

A finger that lands just beside a device still turns it (within 0.85 of a cell),
because a cell is only about 37px wide on a phone. A mouse has to hit the cell.

## Layout

`fitBoard()` makes the board as wide as the window allows once everything around
it has been measured. In a short, wide window (a phone on its side) the rest moves
into a column beside the board. The canvas is drawn at the screen's own resolution.

## Code layout

| File | Contents |
|---|---|
| `rules.js` | The boards, the light tracer, the solver and the points; never touches the page |
| `scores.js` | Everything saved in the browser, checked as it is read |
| `game.js` | State, journeys, panels, input, fitting and drawing |
| `tests/lamp-unto-my-feet.spec.js` | The rules, every board, input and single-board play |
| `tests/journey.spec.js` | Title, journeys, scores, hints, saves, window sizes |
| `tests/lamp-unto-my-feet.touch.spec.js` | Play on an emulated phone |

State lives on the global scope, as in the other games here, so that the tests can
drive the engine directly.

### Saved in localStorage

| Key | Contents |
|---|---|
| `lasermaze-best` | Fewest turns per board, without hints (the game's first name; kept for old saves) |
| `lasermaze-progress` | Highest board open; one more than there are once all are solved |
| `lampuntomyfeet-run` | The journey in hand |
| `lampuntomyfeet-scores` | The top five |
| `lampuntomyfeet-name` | The last name signed |

If the browser refuses storage, all of this is kept in memory until the page closes.

## Bugs fixed

1. Reading saved progress was not guarded, so the game did not start at all in a
   browser that blocks storage.
2. A damaged save could put nonsense in Best, or unlock a fraction of a board.
3. Space or Enter on a focused button turned a mirror instead, and after clicking
   Reset the button kept the focus.
4. Holding Space flipped a mirror over and over, each flip counted.
5. Ctrl+R and Ctrl+Shift+N also worked the game.
6. The solved panel covered the lit board at once.
7. The board was a fixed 600 × 480 picture: blurred on phones and cut off in short
   windows, with the level buttons too small for a finger.
8. The great lamp was still drawn as a red laser.

## Assumptions

- **"Home screen" is the game's title screen.** The high scores are one press away
  there. The game browser has no place for scores, and adding one would be a change
  to every game.
- **Only journeys go on the list.** Single boards are for practice and keep their
  own best number of turns.
- **A hinted board opens the next one but sets no best.**
- **Turning a mirror back counts as a turn**, as it always has, so there is no undo.
- **Pits do not end the game.** The light is swallowed and the player goes on.
- **Lamps let the light through**, so one ray can light several.
- **Names are up to twelve characters**; a blank one becomes "Pilgrim".
- **The difficulty of boards 9 to 16 was judged by measurement**, not by people.
