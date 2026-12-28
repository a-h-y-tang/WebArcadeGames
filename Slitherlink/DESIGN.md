# Slitherlink — Design

## Game concept

Slitherlink (also known as *Loop the Loop* or *Fences*) is a pencil-and-paper
logic puzzle played on a lattice of dots. The player draws a **single closed
loop** along the lattice edges. Numbers printed inside the cells say exactly how
many of that cell's four sides the loop uses. Cells without a number are
unconstrained.

A board is solved when both conditions hold at once:

1. **Every clue is exact.** A `2` has exactly two of its sides drawn, a `0` none.
2. **The lines form one closed loop.** Every dot touches zero or two lines, and
   all the lines are joined together.

## Mechanics

### Board model

Dots sit on an `(rows + 1) x (cols + 1)` lattice. Each edge between neighbouring
dots is empty (`0`), a line (`1`) or a cross (`2`, the player's "not part of the
loop" note). Edges have string keys:

- `H:r:c` is horizontal, `dot(r, c) → dot(r, c+1)`: the **top** side of cell `(r, c)`
- `V:r:c` is vertical, `dot(r, c) → dot(r+1, c)`: the **left** side of cell `(r, c)`

`isSolved()` is `allCluesSatisfied() && isSingleLoop()`. It checks the rules, not
the stored answer. Crosses never count.

### Levels

Twelve boards from 4 × 4 to 10 × 10. In `LEVELS` each row is written as
`'21..  ###.'`: the clues, then `#` for the cells inside the finished loop.
`puzzle()` turns that into a clue grid and a `solution` list of edges.

They were generated offline:

1. Grow a random connected patch of cells that never encloses a hole or touches
   itself at a corner. It prefers to grow thin arms, so the loop winds. Its outline
   is the loop, which must reach all four sides of the board.
2. Take every clue, then remove them in pairs, opposite each other through the
   centre, for as long as `solver.js` can still finish the puzzle.
3. Keep the puzzle if the reasoning it needs suits its place in the list. That is
   the number of "suppose" steps (1 on level 1, 23 on level 12) and how long the
   longest one is (3 marks up to 15).

### The solver and hints (`solver.js`)

`SlitherSolver` works from the marks on the board and never sees the answer:

- **Plain rules.** A clue with all its lines blocks its other sides, and a clue that
  needs every side left takes them. The same goes for dots, which have zero or two
  lines. A line that would close the loop too soon is blocked.
- **Suppose steps.** When the plain rules run out, it tries each open edge both ways
  and picks the *shortest* chain that ends in a contradiction.

`solve()` uses only rules that are proofs, so a puzzle it finishes has exactly one
solution. `nextStep()` returns one deduction with its reason, which `explain()`
puts into words.

`hint()` first looks for a mark that disagrees with the answer and rubs it out.
Otherwise it makes the next deduction. The number or dot it relied on is shaded.

### Drawing

All pointer input goes through one *press* (`stroke`):

- let go without moving: cycle the nearest edge (backwards with the right button);
- hold a finger still for `HOLD_MS`: mark a cross;
- travel: draw along the dots passed. The first edge decides whether the drag draws
  or rubs out, and sliding back over the last piece undoes it. The path between
  two pointer reports is walked in small steps, so a fast drag leaves no gaps.

A second finger is ignored while the first is down. Taps count to the nearest edge
within `0.42 * cell`.

### Undo, moves and saving

`undoStack` holds one entry per tap, drag, hint or restart. Undoing does not give
moves back, except that undoing a restart brings back the old counters.

Everything is saved under one `localStorage` key, `slitherlink-save`: the last
level, best move counts, solved ticks and half-done boards, all by level name so
that levels could be reordered later. Each part is checked when it is read, and the
game plays on without saving if storage is blocked.

### Fitting any screen

The page is a column exactly as tall as the window, and `#board` takes whatever the
rest leaves. `layout()` picks the largest cell that fits (up to 96 px), and a
`ResizeObserver` calls it again whenever that room changes. In short, wide windows
the board moves beside the text. The canvas is backed by real device pixels, and
all board coordinates are CSS pixels.

The shared touch layer normally zooms the page out to fit. This game turns that off
(`fit: false`) and uses the layer only to swap in touch wording.

## Controls

See the table in `README.md`. The game has its own Undo, Hint, Restart and Next
buttons on every device, so nothing depends on a keyboard, and the keyboard alone
can play the whole game.

## Code layout

| File | Contents |
|---|---|
| `index.html` | HUD, level buttons, board, message line, toolbar |
| `style.css` | Theme and the three layouts (desktop, upright phone, sideways) |
| `solver.js` | The logic solver behind hints |
| `game.js` | Levels, board state, rules, saving, drawing, input |
| `tests/slitherlink.spec.js` | Desktop tests |
| `tests/slitherlink.touch.spec.js` | Phone tests, upright and sideways |
| `tests/count-solutions.js` | Independent solution counter |

`game.js` keeps its state and helpers as globals, like the other games here, so the
tests can reach them.

## Testing

The tests were written first and run red. Besides the rules and controls they check:

- **Every puzzle has exactly one solution**, using `count-solutions.js`. It sweeps the
  dots row by row and shares no code or method with `solver.js`. It is itself checked
  against the known number of loops on blank grids (1, 13, 213, 9349).
- **Every hint on every level is right**, from an empty board to the win.
- **Everything fits**, without scrolling, at ten window sizes.

```powershell
npx playwright test Slitherlink/tests/
```

## Bugs found and fixed

In the original game:

1. **One level needed guesswork.** "Winding" (7 × 7) could not be finished by the
   solver's reasoning. All five loops were also small, with many `0`s around them.
   The puzzles were replaced.
2. **Opening another level wiped the board** without warning, and so did a reload.
3. **A second finger marked the first finger's edge again.**
4. **The middle mouse button drew lines.**
5. **Ctrl+R and Ctrl+N counted as R and N.** Holding N ran through the levels.
6. **Space skipped the finished loop** before it could be seen.
7. **Nothing explained a board that looked finished but was not:** all the numbers
   right without one loop, or a closed loop with numbers wrong.
8. **The board was a fixed 560 px**, shrunk and blurry on a phone.

In this version, caught by the tests before release:

9. **The "last line" hint could be wrong.** It only checked that an edge joined two
   dots on the same path, not that they were its two ends.
10. **The solver assumed there was one answer** when closing the loop, so it once
    accepted a puzzle with several. The separate counter caught it.

## Assumptions

1. **Branch name.** This pass was made on `slitherlink`, as its task asked.
2. **No Bible theme.** `CLAUDE.md` lets abstract logic puzzles stay plain when a theme
   would only be decoration.
3. **All levels are open.** A player stuck on one puzzle can try another.
4. **Old best scores are not carried over.** They belonged to puzzles that are gone.
5. **Hints cost the best score, not the tick.** The level still counts as solved.
6. **Score is moves, not time.** A clock would push players toward guessing.
7. **Illegal drawings are allowed.** The game shows the trouble but does not stop it,
   as on paper.
8. **The generator is not in the repository.** The tests prove what matters about the
   puzzles, however they were made.
