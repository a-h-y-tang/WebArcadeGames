# Stacker — Design

## Concept

Stacker is the classic arcade tower-builder. A block slides back and forth at
the top of a growing tower; you tap to drop it. Whatever part of the block
overhangs the one below is sliced off, so the tower gets narrower with every
imperfect drop. Line a drop up perfectly and you keep your full width (and get
a small reward). Miss the stack entirely and the block falls away — that costs
one of your three lives.

The climb is no longer endless. It is divided into **twelve named storeys**,
each one a fixed number of blocks tall and each sliding faster than the last.
Finish the twelfth and the tower is complete — there is a real win state at the
top of the climb, not just a high score.

The name and all of the code here are original to this repo. It is deliberately
unlike anything else in the catalogue: there is no gravity platformer, no
shooter, no grid puzzle. The whole game is one recurring decision — *when to
drop* — and one satisfying piece of geometry — *trim the overhang*.

## Mechanics

### Geometry and the world grid

All game logic — block positions, widths, overlaps, speeds — is expressed in a
fixed **world grid of 480 × 640 units**, whatever size the canvas happens to be
drawn at. Nothing in `update(dt)` or `drop()` knows about pixels on screen; the
renderer applies a single scale transform at the start of every frame. That is
what lets the same code fill a desktop window and a phone screen.

### Sliding and dropping

- **Sliding block.** The active block slides horizontally at a constant speed
  and bounces off the left and right walls. Its speed is set by the current
  storey and ramps a little with each block placed inside that storey.
- **Drop & trim.** When you drop, the active block is compared against the top
  block of the tower:
  - the horizontal *overlap* between the two becomes the new block;
  - the non-overlapping *overhang* is discarded — the tower narrows;
  - drop with **zero** overlap and the block is lost (see *Lives*).
- **Perfect drop.** If the block lands (near-)exactly aligned, no width is lost;
  as a small reward the block regrows slightly (never past `BASE_W`), so a
  skilled player can recover from earlier trims. Perfect drops in a row build a
  **streak**, shown in the HUD.
- **Rising camera & score.** The view follows the top of the tower: each placed
  block scrolls the world down by one block height so the action stays centred.
  Score = blocks stacked. A best score is persisted to `localStorage`.

### Lives

A drop with no overlap at all no longer ends the run outright. It costs one of
**three lives**: the lost block is shown falling away for a moment, the tower
keeps the top it already had, and a fresh block spawns at that width. Losing the
last life ends the run and shows the final score.

This is the single biggest change to how the game feels. The old game ended on
the first mistake, which on a phone — where the first tap is often a
misjudged one — meant runs that lasted two seconds. Three lives make the twelve
storeys reachable.

### The twelve storeys

`STAGES` is a plain table, one row per storey:

| Field | Meaning |
|---|---|
| `name` | The storey's name, shown under the HUD |
| `blocks` | How many blocks must be placed to clear the storey |
| `speed` | Slide speed (world units / second) for the storey's first block |

Within a storey the slide speed ramps by `SPEED_RAMP` for each block placed, so
the storey gets harder as it goes and the next storey picks up faster than the
last one started. The twelve rows run from a gentle 110 units/s up to 340, and
from 4 blocks up to 8 — **69 blocks in all**, roughly two to three minutes of
clean stacking.

`stageBlocks` counts the blocks placed inside the current storey. When it
reaches the storey's `blocks`, `advanceStage()` runs: the player is given a
`STAGE_BONUS` of width back (never past `BASE_W`) as a reward for getting that
far, a short "storey complete" banner is shown, and the next row takes over.
Clearing the last row sets `state = 'won'` and shows the win overlay.

### Difficulty curve

Three dials move together, so the game gets harder in a way the player can feel
but not be ambushed by:

1. **Speed** rises inside a storey (`SPEED_RAMP` per block) and jumps again at
   each new storey.
2. **Width** only shrinks, apart from perfect drops and the storey bonus — so a
   sloppy early storey is paid for later.
3. **Blocks per storey** grows from 4 to 8, so the later storeys demand a longer
   run of good drops.

## Controls

| Input | Action |
|---|---|
| Space / Enter / ↓ | Drop the block (and start / restart from an overlay) |
| Click or tap the tower | Drop the block |
| P, or the ❚❚ button | Pause / resume |
| Start / Play Again button | Start or restart |

There is intentionally no left/right control: the block moves on its own and the
only input that matters is the timing of the drop. That is also what makes the
game work unchanged on a phone — one tap anywhere on the tower is the whole
interface.

## Fitting any screen

The tower is drawn in 480 × 640 world units and shown at whatever size the
window has room for:

- `fitBoard()` measures the window, subtracts everything stacked around the
  canvas (body padding, the title, the HUD, the storey name, the buttons, the
  hint line) rather than guessing at it, and picks the largest 480 × 640
  rectangle that still fits. The canvas's backing store is resized to match, so
  the picture is crisp instead of being stretched by CSS.
- `viewScale` is the resulting units-per-pixel factor. `draw()` applies it once
  as a transform, and `worldX()` inverts it for pointer input, so a tap lands
  where the player aimed at any size.
- The size is clamped to `MIN_VIEW_W` / `MAX_VIEW_W`: below the minimum the
  blocks stop being readable, above the maximum it just wastes screen.
- `maybeFit()` re-measures a few times a second from inside the render loop.
  This is deliberate: the shared touch layer reserves room for its button bar by
  padding the body, which fires no `resize` event, and a phone's address bar
  slides in and out without firing one either.

On a phone the shared `../shared/touch-controls.js` layer adds a ❚❚ pause button
and rewrites the keyboard wording in the overlay ("Press Space" → "Tap"), so no
instruction mentions a key the player does not have.

## Code shape

The code follows the conventions of the other games in this repo so the
Playwright suite can drive it deterministically:

- Motion is time-based (units per second) and integrated by `update(dt)` with
  `dt` in seconds. `update(dt)` only slides the active block and has **no**
  `state` gate, so tests can freeze the render loop (`state = 'paused'`) and
  step the simulation exactly.
- The core game logic is `drop()`, a pure, event-driven function: it computes
  overlap, trims the block, grows the tower, scores, advances the storey, spends
  a life, spawns the next block, or ends the game. It takes no time argument and
  depends only on the current `tower` / `active` state, so tests can set up an
  exact geometry and assert the result.
- Game objects (`tower`, `active`, `stage`, `lives`), tunables, and lifecycle
  functions are plain top-level declarations — no modules — so tests read and
  poke them via `page.evaluate`.
- **No randomness and no AI.** The block always starts each storey at a wall and
  slides deterministically, so every layout is reproducible without a seed.

### Key functions

| Function | Responsibility |
|---|---|
| `update(dt)` | Slide the active block, bounce it off the walls, age the falling debris |
| `drop()` | The trim / score / storey / life / game-over step |
| `spawnActive()` | Create the next sliding block above the tower at the current top width and the current storey's speed |
| `currentSpeed()` / `perfectTol()` | The storey's slide speed, and the width of the perfect window at that speed |
| `advanceStage()` | Award the width bonus, show the banner, move to the next storey, or win |
| `loseLife()` | Spend a life on a missed drop, or end the run |
| `fitBoard()` / `maybeFit()` | Size the canvas to the window (see above) |
| `startGame` / `endGame` / `winGame` / `pauseGame` / `resumeGame` | The state machine (`idle` → `running` → `paused` / `over` / `won`) |

## Bugs found and fixed in this pass

1. **Space after clicking Start restarted the game.** `#btn-start` kept keyboard
   focus after a click, so a later Space both fired the game's `keydown` handler
   *and* re-clicked the focused button — dropping a block and then immediately
   starting a fresh run. Fixed by blurring the button when it is clicked and by
   ignoring drop keys whose `target` is the button.
2. **Resuming twice ran two render loops.** `resumeGame()` scheduled a new
   `requestAnimationFrame` without cancelling the old one, so a double resume
   (easy to trigger with the pause button and the P key together) left two loops
   running and the block slid at double speed. Fixed by cancelling first, in both
   `resumeGame()` and `startGame()`.
3. **Game over froze on the previous frame.** `endGame()` showed the overlay but
   never re-drew, so the canvas behind it still showed the tower as it was
   *before* the fatal drop. All the end-of-run paths now draw once.
4. **Best score could be banked twice.** `endGame()` had no guard, so calling it
   while already over re-ran the `localStorage` write. It now returns early.
5. **A perfect drop was a lottery on the fastest storeys.** The block only ever
   exists at the positions the render loop leaves it at, one frame apart. At the
   top speeds it travels about 7 units in a frame, which is wider than the flat
   4-unit "perfect" window was — so whether a perfectly timed tap counted as
   perfect depended on where the frame boundaries happened to fall, not on the
   player. An auto-player that only ever dropped inside the window stalled on
   the last storey and never finished the tower. `perfectTol()` now widens the
   window to at least half a frame of travel on each side, which guarantees the
   block passes through it on every sweep.
6. **The canvas was a fixed 480 × 640.** On a phone the shared touch layer had to
   zoom the whole page out to make it fit, which left the blocks soft and small;
   in a short desktop window the bottom of the tower fell off the screen. The
   canvas is now sized to the window (see *Fitting any screen*).

## Assumptions

Recorded here because this pass ran unattended, so each ambiguity was resolved
by taking the simpler reading and writing it down.

- **No Bible theme, on purpose.** The repo prefers a wholesome Christian theme
  wherever a game can sensibly carry one, but the catalogue already has
  **Ark Builder** — "help Noah build the ark, one deck of gopher wood at a
  time" — which is the stacking game with that theme, as well as **Temple
  Stones** and **Gopher Wood**. Theming Stacker as well would make it a
  near-duplicate instead of the plain arcade stacker it is there to be. Per
  `CLAUDE.md`, a game may stay unthemed when a theme would only be decoration;
  this is that case. The storey names are neutral and architectural
  ("Foundation", "The Colonnade", "The Spire").
- **"More levels" means storeys, not separate boards.** A stacker has one
  continuous tower, so a "level" is a stretch of that tower rather than a fresh
  screen. Twelve storeys matches how the rest of the repo's polished games
  (Turbo Racer, Gopher Wood, Flood It, …) are staged.
- **A miss costs a life rather than ending the run.** The classic cabinet ends
  on the first miss. Three lives is the simpler way to make twelve storeys
  reachable without changing any of the geometry, and it reuses a HUD idea the
  rest of the repo already uses.
- **Score stays "blocks stacked".** Simple, transparent and monotonic, which
  keeps "score only goes up" easy to test. The storey bonus is paid in width, not
  in points, so nothing has to explain a score jump.
- **"Simpler interpretation" of the camera.** Rather than a smooth scroll, the
  world shifts down by exactly one block height per successful drop, keeping the
  active row at a fixed screen position. It is crisp and trivial to reason about.
- **Perfect-drop tolerance.** A drop within `perfectTol()` units of perfect
  counts as perfect — four units, or half a frame of travel on the faster
  storeys, whichever is larger. The exact feel of it is a choice, not a
  correctness requirement; the tests assert the two unambiguous cases (exact
  overlap trims to the overlap; exact alignment keeps full width) and the rule
  that the window is never narrower than the block's own step.
- **Width can grow but never past `BASE_W`.** Perfect drops and storey bonuses
  regrow the block *toward* the original full width and stop there, so a perfect
  run stays at full width and trims only ever reduce it.
- **The falling debris is cosmetic.** Trimmed slices and missed blocks are drawn
  tumbling away for a few hundred milliseconds. They carry no collision and no
  score, so `drop()` stays pure as far as the tests are concerned.
