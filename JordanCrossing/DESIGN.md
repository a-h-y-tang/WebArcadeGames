# Jordan Crossing — Design Document

## The game

Jordan Crossing is a Bible-themed crossing game. A lamb starts on the grass at
the bottom of the board and has to reach one of five **sheepfolds** along the
top. Between them lie a busy **caravan road**, where camels, donkeys and carts
will knock the lamb over, and the **River Jordan**, which is too deep to wade —
the lamb has to ride the floating logs across.

Filling all five folds completes a **stage**. There are twelve named stages,
following Israel's crossing of the Jordan in Joshua 3–4, bracketed by the
shepherd imagery of Psalm 23: *Quiet Waters*, *Green Pastures*, *The Camp at
Shittim*, *Fords of the Jordan*, *The Ark Goes Before*, *Feet at the Brink*,
*Waters Stand in a Heap*, *Dry Ground in the Midst*, *Twelve Stones Taken Up*,
*The Camp at Gilgal*, *Plains of Jericho* and *Home to the Fold*.

The code keeps the genre's internal names: `frog` is the lamb, the road's `cars`
are caravan traffic, `logs` float on the river, and `bays` are the sheepfolds.

## Controls

| Input | Action |
|---|---|
| Arrow keys or WASD | Hop one cell |
| P | Pause / resume |
| Any arrow or WASD, or the Start button | Start or restart |
| Swipe or tap the board (touch) | Hop in that direction; a tap hops forward |
| On-screen d-pad and ❚❚ (touch) | The same hops and pause |

The touch controls come from the repo's shared `../shared/touch-controls.js`,
which turns taps into the very same keyboard events the game already listens
for — so there is exactly one input path to reason about and to test.

## Architecture

A single HTML page with no dependencies: `index.html`, `style.css`, and
`game.js`. Every piece of game state and the helper functions are declared at
the top level of `game.js`, so they live in the page's global scope. This keeps
the code simple and lets the Playwright suite drive and inspect the game
directly (`frog`, `obstacles`, `bays`, `state`, `score`, `lives`, `level`,
`view`, `moveFrog()`, `die()`, `resolveGoal()`, `fitBoard()`, …) — the same
convention the other games in this repo use.

## Grid & layout

The board is always a **13 × 13 grid of 40-unit cells** in game coordinates — a
520 × 520 world. Rows, from the top:

| Row(s) | Zone | Behaviour |
|---|---|---|
| 0 | Home | five sheepfolds at fixed columns; land in an empty one to score |
| 1–5 | River | log lanes — the lamb **drowns** unless it is standing on a log |
| 6 | Median | safe |
| 7–11 | Road | traffic lanes — a beast or cart **knocks the lamb over** |
| 12 | Start | safe; the lamb spawns here (centre column) |

The lamb hops one cell per key press. Horizontal position is clamped to the
board; it can never move below the start row, and moving up into row 0 triggers
goal resolution.

## Fitting any screen

The board is drawn at whatever size the page has room for, but **the game world
never changes**. `fitBoard()` measures the window and everything that is not the
board — the body padding (which the shared touch layer also uses to reserve room
for its buttons), the title, the HUD, the stage name, the hint and the verse,
plus the gaps between them — then picks the largest whole number of screen
pixels per cell that still fits, between 18 and 40. The canvas is resized to
`cell × 13` CSS pixels, with a device-pixel-ratio backing store so the art stays
crisp, and `draw()` sets a single scaling transform.

Because only the transform changes, hop distances, lane speeds and collisions
are bit-for-bit identical on a phone and on a desktop, and a resize mid-game
cannot move the lamb. `CELL` stays 40 everywhere in the logic; `view.cell` is
the drawn size.

Width is measured from the window, never from the centred container: the
container shrinks to fit its contents, so measuring it would hand back the width
the board already has and the board could never grow again.

The page helps the fit rather than fighting it:

- `#container` is capped at the window width, so the long verse cannot make the
  page wider than the screen and force the touch layer to zoom the whole page
  out. On an iPhone 13 the page now sits at zoom 1.0 with a 351 px board — 90 %
  of the screen width — instead of a page zoomed to 65 %.
- Headings, HUD and hints are sized with `clamp()`; the overlay's text is sized
  from the board's own width (`--board-w`), so start, pause and game-over screens
  fit whatever board they are drawn over.
- On a touch device the page verse gives way to the board; the same verse greets
  the player on the title screen inside the overlay instead.
- A window under 560 px tall — a phone held sideways, a small laptop — drops the
  trimmings so the board itself stays as large as it can be.
- A phone held **sideways** cannot do better: the on-screen buttons need the
  bottom third of the screen. When the fitted cell would fall below the minimum,
  `#rotate-hint` asks the player to turn the phone upright.

## Coordinates

Obstacles (logs and traffic) move **continuously in game units**; the lamb hops
on the grid but its `x` can drift sub-cell while riding a log. Collision uses the
lamb's **centre x** against each obstacle's `[x, x + width]` span within the same
row — simple, forgiving, and deterministic.

Hopping off a log onto dry land **snaps `x` back to the nearest column**, so the
sheepfolds line up with where they look to be. A hop from one river row to the
next keeps the drift, because the lamb is still being carried.

## Deterministic lanes

Every lane is described by a static `LANES` entry (`row`, type, direction,
speed, obstacle count, length). Obstacles are laid out at evenly-spaced start
positions with **no `Math.random`**, so the world is fully reproducible — a
requirement for reliable tests. Each obstacle moves `dir · speed · dt` per frame
and wraps to the opposite edge when it leaves the screen.

## Stages

`LEVELS` is a table of twelve entries. Each one names the stage and sets four
dials that `buildObstacles()` applies to the static lanes:

| Field | Effect |
|---|---|
| `speed` | multiplies every lane's base speed (1.00 → 1.90) |
| `logTrim` | cells taken off logs of three cells or more, never below two |
| `extraCars` | extra single-cell beasts on the fast lanes (3 → up to 4) |
| `extraCarts` | extra two-cell carts on the slow lanes (2 → up to 3) |

Past the twelfth stage the name repeats with a number (*Home to the Fold 2*) and
the speed keeps climbing by 4 % a stage, capped at `MAX_SPEED_FACTOR` (2.6×), so
a very long run gets harder but never impossible.

The table is tuned against three properties the test suite enforces, rather than
by eye:

- no log is ever shorter than **two cells**;
- no road lane is ever more than **half** blocked by traffic;
- at **every** stage, the narrowest moment — how long a gap in the traffic, or
  the usable middle of a log, sits over one column — stays above **0.25 s**.

That last one is the fairness floor. The curve runs from about 1.0 s at *Quiet
Waters* to 0.35 s at *Home to the Fold*, bottoming out near 0.27 s once the
speed cap bites.

A new stage resets the folds, rebuilds the traffic, returns the lamb to the
start and shows a banner naming the stage for 1.8 seconds.

## Game loop

`requestAnimationFrame` drives the loop. Each frame computes a real delta-time
`dt` (seconds, capped at 50 ms to avoid huge jumps after a tab switch), advances
obstacles, resolves the lamb's interaction with its current lane, and redraws.

## Lamb–lane resolution

Each frame, the lamb's current row decides what happens:

- **Road:** if any beast or cart in that row overlaps the lamb → `die()`.
- **River:** if the lamb is on a log, it **rides** with that log
  (`frog.x += dir · speed · dt`); being carried off either edge → `die()`. If it
  is on water but on no log → `die()` (drown).
- **Safe / start / median:** nothing.

Reaching row 0 is handled at hop time: `resolveGoal()` checks whether the lamb's
column matches an unfilled fold. A hit fills the fold and scores; a miss (wrong
column or an already-filled fold) is fatal.

## State machine

`state` is one of four values, mirroring the repo's other games:

```
idle ──► running ──► paused ──► running
                 └──► over ──► running
```

## Scoring

- **+10** each time the lamb advances to a row nearer the goal than it has
  reached this trip (`maxRow`).
- **+50** for landing in a fold.
- **+100** bonus for filling the last fold of a set, which also advances the
  **stage**.

## Lives & game over

The lamb starts with **3 lives**. Any death decrements `lives` and respawns at
the start cell; at 0 lives the game ends, the best score is persisted, and the
game-over screen names the stage that was reached.

## Persistence

`localStorage` stores the all-time best score under `jordan-crossing-best`, read
on load and written only when beaten. Early versions of this game kept it under
`frogger-best`; that key is still read as a fallback, so a score set before the
rename is not lost.

## Tests

Tests live in `tests/` and run with the repo-wide Playwright setup:

- `jordan-crossing.spec.js` — the desktop suite (keyboard and mouse): initial
  state, starting, movement, road and river hazards, reaching home, the named
  stages and their fairness properties, fitting the screen at six window sizes,
  grid snapping, lives and game over, best-score persistence and migration,
  pause and resume.
- `jordan-crossing.touch.spec.js` — the phone suite, run against an emulated
  iPhone 13 with touch only: the d-pad and swipes, the board filling the screen
  without the page being zoomed out, the whole board sitting above the buttons,
  readable HUD text, and the sideways-phone hint.

## Assumptions

Where the brief left room, the simpler reading was taken and noted here.

- **`DESIGN.md`, not `design.md`:** this file was previously lowercase, to match
  the older games. The recently polished games (Geo Dash, Temple Stones) use
  uppercase `DESIGN.md`, so it has been renamed to match them and the brief.
  Only the name and the contents changed; nothing links to it by case.
- **Twelve stages, not endless variety:** the brief asked for more levels. A
  named, hand-tuned table of twelve was chosen over procedurally generated lane
  layouts, because a fixed table keeps the world deterministic — which is what
  makes the suite reliable — and gives the stages names worth reading.
- **Stages change the dials, not the map:** the row layout (river, median, road)
  is the same at every stage. Only speed, log length and traffic density change.
  Rearranging the rows per stage would have meant re-tuning collision and
  scoring for each layout for very little gain.
- **Scaling the drawing, not the world:** fitting the screen could have been
  done by changing `CELL` and recomputing every position. Scaling only the
  drawing transform was chosen instead: the logic, the saved scores and the
  whole test suite stay valid at any size, and a mid-game resize cannot nudge
  the lamb into a cart.
- **A minimum cell of 18 px:** below that the lamb and the traffic stop being
  readable. A sideways phone hits this floor, so it is told to turn upright
  rather than given an unplayable board.
- **Logs only, no turtles or diving:** the river uses only logs — the simpler
  interpretation of "stand on something floating".
- **Centre-based collision** rather than full box overlap — forgiving and easy
  to reason about; the simpler choice that still feels fair.
- **No timer:** the arcade original gives each trip a countdown. The brief asked
  for more levels and a game that works on a phone, not for new rules, so the
  gameplay and the controls are unchanged.
