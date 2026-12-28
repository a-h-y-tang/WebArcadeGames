# Hitori — Design

## Concept

**Hitori** ("alone" in Japanese) is a pencil-and-paper logic puzzle by Nikoli.
You shade cells in a grid of numbers until three rules hold at once. It is pure
deduction: no timing, no randomness, no opponent.

## Rules

1. **No repeats in the light.** Among the white cells, no number appears twice in
   a row or column.
2. **No touching shadows.** No two shaded cells are side by side.
3. **One connected sea.** Every white cell can be reached from every other,
   moving up, down, left and right through white cells.

## Controls

See the table in [README.md](README.md). A plain click shades, a right-click
circles, and the touch layer turns a long press into a right-click. The Circle
button is there because a long press is hard to discover.

Space and Enter are left to a button when one has focus. Shortcuts with Ctrl, Alt
or Cmd are left to the browser, except Ctrl/Cmd+Z.

## Architecture

| File | Holds |
|---|---|
| `logic.js` | Rules, reasoning solver and puzzles. Never touches the page |
| `game.js` | Marks, undo, hints, saving, drawing, input, board sizing |

Both are classic scripts, so the page opens from disk and the tests can reach
everything as globals.

A cell is `WHITE` (0), `BLACK` (1) or `CIRCLE` (2). The rules treat a circle as
white. The solver reads `CIRCLE` as "known white" and `WHITE` as "not known yet".

### The solver

`nextStep(grid, marks)` returns the easiest mark that can be proved, with a
sentence saying why and the cells that force it:

| Rule | Reasoning |
|---|---|
| `beside` | It touches a shaded cell, so it is white |
| `repeat` | Its line already has that number on a known white cell, so shade it |
| `between` | It sits between two equal numbers, one of which is shaded |
| `pair` | Two equal numbers touch, so any other in that line is shaded |
| `join` | Shading it would split the white cells |
| `ahead` | Try a mark, follow `beside` and `repeat`, and a rule breaks |

`solve(grid)` repeats this until every cell is known. Because every step is
proved, finishing also proves that the answer is the only one.

Hints use the same function. They first clear any mark that disagrees with the
answer. They pass over `beside` steps, which are too obvious to be worth a hint.

### The puzzles

The twelve grids were generated once, offline, and stored as text:

1. Shade random cells, never touching or splitting the board, until no more fit.
   This matters: if another cell could still be shaded, the puzzle would have a
   second answer.
2. Fill the white cells from a random Latin square, and give each shaded cell a
   number copied from a white cell in its row or column.
3. Keep the grid only if `solve()` finishes it.

They are ordered by size and by how many `ahead` steps they need: none for the
first five, rising to seven for the last. Levels are Easy (1–4), Medium (5–8) and
Hard (9–12).

### Fitting any screen

`fitBoard()` picks the largest square that leaves the heading, status line and
buttons in view, up to 620 px. In a short, wide window (a phone on its side) the
board goes on the left and everything else beside it. The canvas is backed by real
device pixels, so it is sharp on a phone. The status line has a fixed height, so a
long hint never moves the board under the player's finger.

### Saving

`hitori-save` holds the current puzzle, the puzzles solved, and the marks on each
board. Anything malformed in it is ignored, and the game still runs when storage is
blocked.

## Testing

`tests/hitori.spec.js` covers the rules, puzzles, marks, hints, keyboard, saving
and ten window sizes. Its one-answer test is an exhaustive search written
separately from the game's solver, so the two check each other.
`tests/hitori.touch.spec.js` plays by touch on an emulated phone, upright and
sideways.

## Bugs found and fixed

1. **Every puzzle had eight answers.** None could be settled by logic. All twelve
   now have exactly one.
2. **The three puzzles were one puzzle.** B was A transposed and C was A with its
   numbers swapped, all with the same cells shaded.
3. **Breaking rule 3 was never reported.** A board with no other fault but a
   cut-off cell said "No conflicts — keep going" and never finished, with no clue
   why. Cut-off cells now turn blue and the status line counts them.
4. **Red rings buried the board.** Every repeat was ringed before the first move.
   Repeats are now red numbers, and rings are kept for touching cells.
5. **Reset could not be undone, and nothing was saved.** Both fixed.
6. **The board was a fixed 420 px** and blurry on a phone.

## Assumptions

- **No Bible theme.** `CLAUDE.md` lets abstract logic puzzles stay plain when a
  theme would only be decoration, as it would be here.
- **"More levels" means more puzzles.** All are open from the start, so nobody is
  stuck behind a hard one.
- **A stored set, not a generator in the game.** It is simpler, and every board can
  be checked by the tests.
- **A hint makes the mark** rather than only pointing at it, and the solved message
  says how many were used. There is no other penalty.
- **Branch name.** `hitori` still exists on the remote from the pull request that
  first added the game, so this work is on `hitori-polish`.
