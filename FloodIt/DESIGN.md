# Flood It — Design

## Game concept

Flood It is a single-player colour puzzle played on a square grid of randomly
coloured tiles. The board is flooded starting from the **top-left corner**.
That corner, and every tile connected to it that shares its colour, forms the
**flood region**. On each move the player chooses a new colour; the whole flood
region recolours to that colour and immediately absorbs any orthogonally
adjacent tiles of the new colour, so the region grows.

The goal is to make the **entire board a single colour** before the move budget
runs out. A run climbs a ladder of **twelve levels**: the boards grow from 6 × 6
to 20 × 20, the palette grows from four colours to six, and the move budget gets
tighter relative to the work each board takes.

## Mechanics

- **Flood region:** the connected component (4-directional) of same-coloured
  tiles that includes the top-left tile `(0,0)`. It is outlined in white on the
  board so the player can see exactly what the next move will move.
- **A move:** pick colour `c`.
  - If `c` is already the current flood colour, the move is a no-op and is
    **not** counted (its swatch is dimmed to say so).
  - A colour outside the level's palette is ignored.
  - Otherwise, recolour every tile of the flood region to `c`. This merges the
    region with any neighbouring `c`-coloured tiles, which become part of the
    region for the next move. One move is consumed.
- **Level cleared:** every tile shares one colour (`regionSize() === SIZE²`).
  The run moves on to the next level, with a bigger board and a fresh budget.
- **Out of moves:** the budget reaches 0 before the board is unified. The level
  is lost, but the run is not: **Retry Level** deals a new board for the same
  level. The best level already reached is kept.
- **Run won:** level 12 is cleared. The overlay reports the total moves spent.
- **Best:** the highest level ever cleared, persisted in `localStorage` under
  `floodit-best-level`. Shows `—` until a first level is cleared.

## The twelve levels

| Level | Board | Colours | Moves | Greedy needs | Slack |
|---|---|---|---|---|---|
| 1 | 6 × 6 | 4 | 12 | 7.8 | 54 % |
| 2 | 8 × 8 | 4 | 14 | 10.3 | 36 % |
| 3 | 8 × 8 | 5 | 17 | 12.8 | 33 % |
| 4 | 10 × 10 | 5 | 20 | 16.0 | 25 % |
| 5 | 10 × 10 | 6 | 23 | 18.9 | 22 % |
| 6 | 12 × 12 | 5 | 24 | 19.0 | 26 % |
| 7 | 12 × 12 | 6 | 27 | 22.6 | 19 % |
| 8 | 14 × 14 | 5 | 27 | 21.9 | 23 % |
| 9 | 14 × 14 | 6 | 31 | 26.4 | 17 % |
| 10 | 16 × 16 | 6 | 35 | 29.8 | 17 % |
| 11 | 18 × 18 | 6 | 38 | 33.4 | 14 % |
| 12 | 20 × 20 | 6 | 43 | 37.6 | 14 % |

"Greedy needs" is the mean number of moves a deliberately weak **greedy player**
takes — always pick the colour that grows the region most *this* turn, with no
lookahead — measured over 600 random boards per level. Every budget leaves that
player about four to five moves of slack. Because the work grows faster than the
slack does, the same four or five moves are 54 % headroom on level 1 and 14 % on
level 12: that shrinking fraction, not the board size alone, is the difficulty
curve. It falls as a trend rather than strictly — adding a colour costs more
than adding two rows, so levels 6 and 8 sit a little easier than the level
before them.

The greedy player is not a historical note: it ships inside the game as
`greedySolveMoves()`, where it both vets every dealt board and lets the tests
check the curve from the running code.

## Guaranteed-solvable boards

`generateBoard()` does not simply deal a random board. It deals one, runs the
greedy player over it, and keeps it only if greedy play clears it inside the
level's budget; otherwise it tries the next seed (up to 40). So no board that
even plain, unthoughtful play cannot finish is ever put in front of a player.
A human who looks one move ahead has more room still.

## Determinism

Board generation uses a seedable PRNG (mulberry32) rather than `Math.random`.
`startLevel(n, seed)` and `startGame(seed)` accept an optional integer seed so
tests can reproduce exact boards. Without one, the seed comes from `Date.now()`.

## Fitting the screen

The board used to be a fixed 500 × 500 canvas. On a phone the shared touch layer
could only zoom the whole page out to fit it, which made the game a thumbnail.
It is now sized to the screen it is on:

- `fitBoard()` picks the largest whole number of pixels per tile (12–64) whose
  board still fits, and sizes the canvas to `cell × SIZE` exactly, so the canvas
  has no CSS scaling and the tiles stay crisp.
- Everything that is *not* the board is **measured, not guessed**: body and
  container padding, the title, the HUD, the level line, the palette, the hint,
  the gaps between them, and the bottom padding the shared touch bar reserves.
- Width is taken from the **screen** (`visualViewport.width × scale`, capped by
  `window.innerWidth`), never from the page. The touch layer fits a game by
  widening the layout viewport; measuring the page instead would feed its own
  zoom back into the board size and never settle.
- The container shrinks to fit its widest child, and every child is either
  exactly as wide as the board (the palette, via `--board-w`) or capped in `em`
  (the HUD, the hint). Nothing stretches the page to the width of the window,
  which is what lets the touch layer leave the page at zoom 1 — on an iPhone 13
  the board is about 92 % of the screen width instead of a zoomed-out square.
- Overlay text is sized from `--board-w`, so the start, cleared, lost and won
  screens stay inside the board at every size.
- `fitBoard()` runs on load, on `resize`, on `orientationchange`, on
  `visualViewport` resize and whenever a level starts; the resize path is
  debounced through `requestAnimationFrame`.

## Controls

- **Pointer:** click or tap one of the colour swatches below the board — or tap
  a **tile on the board**, which plays that tile's colour. On a phone that is
  the fastest control there is, and it needs no new UI.
- **Keyboard:** `1`–`6` pick the matching colour, `N` (or `Enter`) takes the
  next step from an overlay — start, next level, retry — and `R` starts a whole
  new run from level 1.
- **Touch bar:** the shared `TouchControls` layer adds **Next** (`n`) and
  **New** (`r`) buttons and rewrites the keyboard hint.

## State model

`state` is one of `idle` (before the first interaction), `running`, `cleared`
(this level is done, more to come), `won` (all twelve done) or `lost` (out of
moves). Global `let` bindings (`grid`, `level`, `movesLeft`, `maxMoves`, `SIZE`,
`NCOLORS`, `CELL`, `state`, …) are exposed for the Playwright suite, matching the
convention used by the other games in this repo.

Key functions exposed globally:

- `startGame(seed?)` — begin a fresh run at level 1.
- `startLevel(n, seed?)` — begin level `n` (1-based).
- `advance()` — whatever the overlay button does from here.
- `pickColor(colorIndex)` — play a colour.
- `pickAt(row, col)` — play the colour of a board tile.
- `regionSize()`, `regionMask()`, `floodColor()`, `isWon()` — board queries.
- `greedyMoves()` — moves the greedy player would still need from here.
- `fitBoard()` — re-fit the board to the screen.

## Tests

`tests/floodit.spec.js` (desktop) and `tests/flood-it.touch.spec.js` (an
emulated iPhone 13) are Playwright suites run by the repo's root config. They
cover the level ladder level by level, the guaranteed-solvable deal, the move
rules, clearing and losing, the best-level record, the responsive board at four
window sizes, and play by touch.

## Assumptions

Where the brief left something open, the simpler reading was taken and is noted
here.

- **Unthemed.** `CLAUDE.md` asks for a wholesome Christian theme "wherever a
  game can sensibly take one", and allows abstract logic puzzles to stay
  unthemed "when a theme would only be decoration". Flood It is pure
  connected-component logic: there are no characters, no story and no objects,
  only coloured tiles, so a theme here would be names painted on an abstraction
  rather than anything the player does. It is therefore left unthemed, as
  2048, Nonogram, Sudoku and the other abstract puzzles in this collection are.
- **Twelve levels, not endless.** A ladder that ends gives the run a finish to
  reach; an endless one would need generated difficulty past 20 × 20, where
  tiles get too small to tap on a phone.
- **Losing costs the level, not the run.** Running out of moves on level 11
  sending the player back to level 1 would be punishing for a family audience,
  so a loss re-deals the same level and the best level is kept.
- **Best = highest level cleared.** The old version scored "fewest moves to win"
  under `floodit-best`. With twelve different boards that number no longer means
  one thing, so Best is now the highest level cleared, under the new key
  `floodit-best-level`. The old key is left alone rather than migrated: a move
  count cannot be read as a level.
- **No-op moves are free.** Re-selecting the current flood colour does nothing
  and is not charged a move. This is the standard, player-friendly rule.
- **No undo.** The move budget is the whole tension of the puzzle, and an undo
  would quietly remove it. Retry Level is the forgiving path instead.
