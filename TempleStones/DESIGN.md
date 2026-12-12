# Temple Stones — Design

Temple Stones is a Bible-themed falling-block puzzle about the building of
Solomon's temple, where *"only blocks dressed at the quarry were used, and no
hammer, chisel or any other iron tool was heard at the temple site"*
(1 Kings 6:7). The stones arrive already cut; the player's job is to set them
into complete courses.

Everything is plain HTML, CSS and one classic (non-module) `game.js`, so the
game state is reachable from the Playwright tests as globals and `index.html`
runs straight from the file system with no build step.

## Concept

Seven stone shapes fall one at a time into a 10 × 20 well. The player slides
and rotates each stone so the stones pack into complete horizontal rows. A
completed row is a finished **course** of the temple: it is set in place, scores
points and collapses the rows above it. Clearing lines raises the level, the
stones arrive faster, and the game ends when a new stone can no longer fit at
the top of the well.

The code keeps the genre's internal names — the seven pieces are tetrominoes
named I, O, T, S, Z, J and L — while the presentation names them after temple
materials: gold, marble, porphyry, olive wood, terracotta, lapis and cedar.

## Mechanics

- **Stones** are square 0/1 matrices. Rotation turns the matrix 90° clockwise
  and then tries simple horizontal **wall kicks** (0, −1, +1, −2, +2 columns)
  before the rotation is rejected.
- **Collision**: a stone collides when any of its filled cells leaves the
  left/right/bottom bounds or overlaps a locked cell. Cells above the ceiling
  (`y < 0`) are allowed so a stone can spawn and rotate there.
- **Locking**: when gravity or a hard drop can no longer move a stone down it is
  written into the board. A cell locked above the ceiling ends the game.
- **Line clears**: full rows are removed and empty rows are inserted at the top.
  Points are `[100, 300, 500, 800][n-1] × level` for 1–4 rows at once, so a
  four-row clear at level 12 is worth 9 600.
- **Scoring extras**: a soft drop scores 1 point per cell, a hard drop 2 points
  per cell dropped.
- **Seven-bag randomiser** (`bag`): each bag holds one of every shape, shuffled.
  Stones are drawn from the bag until it is empty, then a fresh bag is shuffled.
  Over any seven consecutive stones every shape appears exactly once, so there
  are no long droughts and no floods of the same shape.
- **Next queue** (`nextQueue`): the next three stones are always visible. The
  queue is refilled from the bag as stones are taken from its front.
- **Hold** (`held`): one stone can be set aside in the hold box and swapped back
  later. Holding is allowed once per stone — `holdUsed` blocks a second swap
  until the next stone locks — so it cannot be used to stall.
- **Ghost stone**: a translucent preview shows where the current stone will
  land.
- **Line-clear flash and course banner** are purely visual: the cleared rows
  flash for 180 ms and a level-up banner names the new course for 1.6 s. Both
  are time-stamped overlays drawn by `draw()`; no game logic waits for them.

## Levels and courses

The level is `min(MAX_LEVEL, floor(linesCleared / 10) + 1)`, so a level lasts ten
cleared lines. `MAX_LEVEL` is **20** and each level has a name from `COURSES`,
the courses of the temple from the foundation to the glory filling the house
(1 Kings 6–8). The level number and its course name are shown in the HUD, and a
banner announces each new course across the well.

Gravity shortens geometrically: `dropInterval() = max(60, 800 × 0.85^(level−1))`
milliseconds, i.e. 800 ms at level 1, ~418 ms at level 5, ~185 ms at level 10
and the 60 ms floor from level 18. The old curve was a straight subtraction that
bottomed out at 100 ms by level 11, after which nothing changed; the geometric
curve keeps every one of the twenty levels distinct.

| Level | Course | Level | Course |
|---|---|---|---|
| 1 | Foundation Stones | 11 | Gold Overlay |
| 2 | Quarry Gate | 12 | Cherubim Wings |
| 3 | Cedar Beams | 13 | Lampstands |
| 4 | Outer Court | 14 | Table of Bread |
| 5 | Bronze Sea | 15 | Altar of Incense |
| 6 | Pillar Jachin | 16 | Veil of Blue |
| 7 | Pillar Boaz | 17 | Most Holy Place |
| 8 | Great Court | 18 | Ark Brought Up |
| 9 | Olive Doors | 19 | Dedication Feast |
| 10 | Holy Place | 20 | Glory Fills the House |

## Board and rendering

- The well is always **10 columns × 20 rows**. The cell size is not fixed:
  `fitBoard()` measures the space the page has left over and picks the largest
  whole number of pixels per cell that fits, clamped to `MIN_CELL`…`MAX_CELL`
  (11–32 px). The canvas is then resized to `COLS × CELL` by `ROWS × CELL`, so
  the well keeps its 1 : 2 shape on every screen and the canvas pixel grid always
  matches the CSS pixels (no blurring).
- `fitBoard()` subtracts the real page chrome rather than guessing: body and card
  padding, the HUD, the side panel when it sits above the board on a narrow
  screen, and the bottom padding the shared touch bar reserves. It runs at
  startup, on `load`, on `resize`, on `orientationchange` and on
  `visualViewport` resize, and it only resizes the canvas when the cell size
  actually changes, so it cannot fight the shared touch layer's own zoom.
- The width budget is measured from the **window**, never from the card. The
  card shrinks to fit its contents, so measuring it would hand back the width
  the well already has: the well could then only ever ratchet down, never grow
  back when the window was made bigger.
- The previews are sized before the well, because their size does not depend on
  it. That keeps the measurement acyclic: previews → side panel → well.
- `fitBoard()` publishes the well's width as the `--board-w` custom property and
  the overlay sizes its heading, button and text from it, so the start, pause
  and game-over screens fit inside the well however small it is. A well at its
  minimum also gets a `tiny` class, which drops the verse from the overlay.
- Rendering is a full repaint per frame on a 2D `<canvas>`: background, grid,
  locked stack, ghost, falling stone, then any flash or banner. Two small
  canvases draw the hold stone and the three-stone next queue; both are sized by
  `fitBoard()` too, and the queue is drawn in a column on a wide screen and in a
  row on a narrow one.
- The loop is timestamp-driven with `requestAnimationFrame` (never
  `setInterval`), matching the other games in this repo. Gravity fires when the
  elapsed time passes `dropInterval()`.

## Layout and mobile

- One flexible card: HUD on top, then the well beside its side panel. Below
  **600 px** the side panel moves above the well and becomes a row — hold box,
  next queue, then the help text — and the card's padding and the HUD shrink so
  the well gets the height instead.
- The shared `../shared/touch-controls.js` adds the on-screen D-pad, a **Drop**
  button, a **Hold** button and a pause button on a touch device, rewrites the
  keyboard wording for touch, and zooms the page so everything fits. Because
  `fitBoard()` already reserves room for that bar, the well fills the screen it
  is given instead of being zoomed out to a thumbnail.
- Swipes on the well work too: swipe left/right to slide the stone, up to
  rotate, down to soft drop (the shared layer turns each swipe into the matching
  arrow key).
- A phone held **sideways** is the one case the well cannot be made comfortable:
  the shared D-pad needs about half of a 390 px-high screen, which leaves the
  well below `MIN_CELL`. Rather than pretend, the game shows a single line —
  *Turn your phone upright for a bigger well* — whenever the touch controls are
  on, the screen is wider than it is tall, and the height left over is under
  `MIN_CELL` per row. It disappears as soon as the phone is upright.
- A short, wide window (`max-height: 520px`) drops the keyboard help and shrinks
  the HUD and padding, so what height there is goes to the well.
- The game pauses itself when the tab or app is hidden, so switching away on a
  phone does not cost a game.

## Controls

| Key | Touch | Action |
|---|---|---|
| ← / → | ◀ ▶ or swipe left/right | Move the stone left / right |
| ↑ | ▲ or swipe up | Rotate clockwise |
| ↓ | ▼ or swipe down | Soft drop (one row, +1 pt) |
| Space | **Drop** | Hard drop (slam down and lock, +2 pts per cell) |
| C | **Hold** | Set the stone aside / swap it back (once per stone) |
| P | **❚❚** | Pause / resume |
| Any arrow or Space | any arrow or **Drop** | Start / restart from the overlay |

The **Start / Play Again / Resume** button on the overlay mirrors the keyboard.

## Tests

`tests/temple-stones.spec.js` runs on desktop Chrome (keyboard and mouse) and
`tests/temple-stones.touch.spec.js` runs in the repo's `iphone` project (touch
only, no keyboard). Tests that need a particular shape call the exposed
`spawn(type)` helper or set `current` directly; the seven-bag randomiser is
tested through `bag` and successive `spawn()` calls.

## Assumptions

- **File name** — the repo convention is a lowercase `design.md`, but the task
  brief asked for `DESIGN.md`. This file uses the requested `DESIGN.md` name and
  is the game's design document.
- **Rotation system** — a simplified rotation with basic horizontal wall kicks is
  used rather than the full SRS kick tables. It feels natural for casual play and
  keeps the logic small and testable.
- **Level cap** — the level stops climbing at 20 rather than growing without
  limit, because the drop interval has already reached its 60 ms floor by then
  and an unnamed level 21 would say nothing new. Lines and score keep counting.
- **Hold once per stone** — the usual arcade rule. A second swap is refused
  rather than queued, which is the simpler of the two readings.
- **Canvas size in tests** — the old test asserted a fixed 250 × 500 canvas.
  With a responsive well that size is no longer constant, so the test now
  asserts the 10 : 20 shape, a whole-pixel cell size and that the canvas fits
  the viewport.
- **Best-score key** — the best score moved from `localStorage['tetris-best']`
  to `localStorage['temple-stones-best']` (the game's own name). A value under
  the old key is read once and migrated, so nobody loses a best score.
- **Start keys** — only the arrow keys and Space start the game (they are the
  game's controls), consistent with an arcade "press start" feel.
- No external assets, build step or server: opening `index.html` directly runs
  the game, as the repo README requires.
