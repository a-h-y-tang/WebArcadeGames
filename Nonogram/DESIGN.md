# Nonogram — Design

## Concept

A nonogram (also called a griddler or picture-logic puzzle) hides a black-and-white
picture on a grid. Every **row** and **column** carries a run-length clue: the sizes,
in order, of the consecutive blocks of filled cells in that line. From the clues alone
the player deduces which cells are filled and the picture appears.

This collection draws its twelve pictures from Scripture — a lamp, a cross, the star
over Bethlehem, a fish, Noah's dove, a new heart, a crown, a harp, a lost sheep, an
anchor, the ark itself and the rainbow of the covenant — so the reward for solving a
puzzle is a picture worth looking at, with the verse it comes from.

> "Your word is a lamp to my feet and a light to my path." — Psalm 119:105

It is pure deduction: no timer, no randomness during play, nothing hidden but the
picture. That makes it completely deterministic and a natural fit for test-first work.

## The board

- A grid of `COLS × ROWS` cells. Puzzles come in three sizes: 5 × 5, 10 × 10 and 15 × 15.
- Every cell is in one of three states:
  - `0` **empty** — undecided.
  - `1` **filled** — the player believes this cell is part of the picture.
  - `2` **marked** — the player has ruled this cell out (an ✕). Marks are a memory aid
    only; they never count as filled.
- **Row clues** run down the left gutter, **column clues** across the top gutter. Both
  gutters are sized from the longest clue in that direction, so a 15 × 15 puzzle with
  four numbers in a row still has room for them.

## Clues

For any line (row or column) the clue is the list of run lengths of consecutive filled
cells, read left-to-right / top-to-bottom. A completely empty line has the clue `[0]`
(conventionally drawn as a single `0`).

```
lineClue([■ ■ □ ■])   -> [2, 1]
lineClue([□ □ □])     -> [0]
lineClue([■ ■ ■])     -> [3]
```

The clues shown to the player are derived once from the puzzle's hidden solution, so a
clue can never disagree with its picture.

Every built-in puzzle has **exactly one** grid that satisfies its clues. The test suite
proves it: a counting solver enumerates the arrangements of each row, prunes against the
column clues and stops at two solutions, and the suite fails if any puzzle admits a
second. That is what makes each one a fair deduction rather than a guess.

## Levels

The twelve puzzles are an ordered course, easiest first: the three 5 × 5 pictures, then
six 10 × 10, then the two 15 × 15 (the ark and the rainbow). Each carries a name and a
chapter-and-verse reference.

| # | Picture | Size | Reference |
|---|---|---|---|
| 1 | Lamp | 5 × 5 | Psalm 119:105 |
| 2 | Cross | 5 × 5 | 1 Corinthians 1:18 |
| 3 | Star | 5 × 5 | Matthew 2:10 |
| 4 | Fish | 10 × 10 | Matthew 4:19 |
| 5 | Dove | 10 × 10 | Genesis 8:11 |
| 6 | New Heart | 10 × 10 | Ezekiel 36:26 |
| 7 | Crown | 10 × 10 | 2 Timothy 4:8 |
| 8 | Harp | 10 × 10 | Psalm 33:2 |
| 9 | Lost Sheep | 10 × 10 | Luke 15:4 |
| 10 | Anchor | 10 × 10 | Hebrews 6:19 |
| 11 | The Ark | 15 × 15 | Genesis 6:14 |
| 12 | Rainbow | 15 × 15 | Genesis 9:13 |

- The HUD shows `Puzzle 3 / 12` beside the picture's name.
- Solving a puzzle shows its verse and a **Next puzzle** button; `N` and the Next button
  advance, `P` and the Previous button go back, and both wrap around the twelve.
- A **picker** lists all twelve by name so any of them can be opened directly. Solved
  puzzles are ticked in the list.
- Progress — which pictures have been solved — is kept in `localStorage` under
  `nonogram.solved`, so it survives a reload. Nothing else is stored, and a browser that
  refuses storage simply loses the ticks (every read and write is wrapped in a `try`).

## Fitting the screen

The board is drawn on a canvas whose pixel size is recomputed from the window, not
fixed in the HTML. `fitBoard()`:

1. Measures the width and height left over once the body and card padding, the heading,
   the HUD, the picker, the buttons and the hint line are accounted for (the shared
   touch layer also reserves room for its bar at the bottom).
2. Picks the largest whole-pixel `CELL` for which the clue gutters *plus* the grid still
   fit both ways. The gutters are a multiple of `CELL`, so the whole drawing scales
   together:

   ```
   CELL = min( (availW - pad) / (COLS + rowClueSlots × CLUE_SLOT),
               (availH - pad) / (ROWS + colClueSlots × CLUE_SLOT) )
   ```

   clamped to `MIN_CELL … MAX_CELL`.
3. Sets both the canvas's pixel size and its CSS size to that result and redraws.

It runs at load, on `resize`, on `orientationchange`, on `visualViewport` resize and
whenever a puzzle is loaded (a 15 × 15 needs smaller cells than a 5 × 5). Because the
canvas's pixel size always equals its CSS size, a click's page coordinates map straight
onto cells with no extra scaling — the same arithmetic serves mouse and touch.

On a phone held sideways the grid would fall below a usable cell size, so a hint asks
the player to turn the phone upright. The board still works either way.

## Controls

- **Left click / tap** a cell → toggle it **filled**.
- **Left click and drag** → paint the same state across a run of cells: what the first
  cell became (filled, or cleared) is applied to every cell the pointer crosses. This is
  the one concession to comfort — a long run takes one stroke instead of fifteen clicks.
- **Right click** a cell → toggle it **marked** (✕); right-drag paints marks the same way.
- **Touch:** tap fills, touch and hold marks (the shared touch layer provides the hold).
- **Keyboard:** arrows / WASD move a cell cursor; `F` or `Space` toggles fill, `X`
  toggles a mark, `R` restarts the puzzle, `N` loads the next puzzle, `P` the previous.

## Game phases (`window.game.state`)

- `ready` — the start overlay is showing.
- `playing` — the player is solving.
- `won` — every clue is satisfied.

## Winning

The puzzle is **solved** when, considering only *filled* cells, every row's run pattern
matches its row clue **and** every column's run pattern matches its column clue. That is
the standard nonogram rule: marks are ignored. Since every built-in puzzle has a unique
solution, satisfying the clues means the picture is right.

A **mistakes** counter shows how many currently-filled cells are *not* part of the
solution. It is purely informational — a wrong fill never ends the game; the player just
can't win until every filled cell is correct and complete.

## Testable API (on `window.game`)

- Geometry (recomputed by `fitBoard`): `COLS`, `ROWS`, `CELL`, `ORIGIN_X`, `ORIGIN_Y`,
  `fitBoard()`.
- State: `state`, `grid`, `solution`, `rowClues`, `colClues`, `puzzleIndex`, `solved`
  (the set of solved puzzle names, as an array).
- Pure helper: `lineClue(boolArray)` → run-length array (`[0]` when empty).
- Actions: `toggleFill(x, y)`, `toggleMark(x, y)`, `setCell(x, y, s)`, `isSolved()`,
  `mistakes()`, `reset()`, `loadPuzzle(rows)`, `loadBuiltin(i)`, `next()`, `prev()`,
  `start()`.
- `window.PUZZLES` — the built-in course (`{ name, verse, ref, rows }`).

`loadPuzzle(rows)` takes an array of equal-length strings using `#` for a filled cell and
any other character for empty, computes the clues, and starts a fresh empty grid — the
deterministic entry point the tests use. `loadBuiltin(i)` wraps the index into the twelve,
so `next()` past the last puzzle returns to the first.

## Files

- `index.html` — page shell, canvas, HUD, picker and overlay.
- `style.css` — presentation.
- `game.js` — puzzles, clue derivation, the solver check, layout, rendering and input.
- `tests/nonogram.spec.js` — the desktop Playwright suite.
- `tests/nonogram.touch.spec.js` — the phone suite (iPhone 13 emulation, touch only).

## Assumptions

Decisions taken where the brief was open, kept to the simpler reading:

- **Twelve puzzles, not an endless generator.** Hand-authored pictures can be checked for
  a unique solution and can carry a name and a verse; a generator would give neither.
  "More levels" is therefore read as a fixed, ordered course of twelve.
- **Difficulty is size.** 5 × 5 → 10 × 10 → 15 × 15, rather than a separate difficulty
  setting. The clue count rises with the grid, which is difficulty enough.
- **Progression never blocks.** Every puzzle is open from the start through the picker;
  solving is not a gate. A friendlier reading than locking eleven of the twelve, and it
  keeps the tests independent of each other.
- **Win rule is clue-based**, not "filled cells equal the solution grid". For puzzles with
  a unique solution the two agree, but clue-matching is the honest nonogram rule and is
  what the game checks.
- **Wrong fills are not punished** beyond the informational mistakes counter; there are no
  lives and no time limit.
- **Marks are advisory** and ignored by the solver check.
- **Drag-paint is mouse-only.** On a touch screen a drag is how the page is scrolled, so
  touch keeps tap-to-fill and hold-to-mark and does not paint runs.
- **Progress is per-browser.** `localStorage` only; no accounts, no sync, and a storage
  failure costs nothing but the ticks in the picker.
