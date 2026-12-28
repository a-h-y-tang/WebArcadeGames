# Curling — Design

## Concept

Curling is a turn-based ice sport played against the computer. You and the CPU
alternate sliding 12-pound granite **stones** up a sheet of ice toward the
**house** — the target rings at the far end. A stone slows under friction and
**curls** sideways depending on the handle (rotation) you put on it, and stones
that meet on the way knock each other around.

Once all eight stones of an **end** have been delivered, the team with the stone
nearest the **button** (the centre of the house) scores one point for every one
of its stones lying closer than the opponent's best. Four ends decide the match.

Curling is a game of touch rather than reflexes: the whole skill is choosing the
weight (how hard to throw), the line (where to aim), and the handle (which way
to curl), and then living with the position you have created.

## The sheet

The sheet is 400 × 700 **in its own units**, with the house at the top and the
hack — where you throw from — at the bottom. Those units are not screen pixels:
`fitSheet()` works out how big the sheet can be drawn in the window it has and
`draw()` sets one transform, so a phone and a laptop play exactly the same game
at different sizes (see [Fitting the screen](#fitting-the-screen)). Real sheets
are far longer relative to their width; the approach is compressed so the whole
sheet fits on one screen.

| Feature | Position | Meaning |
|---|---|---|
| Back line | `y = 88` (`HOUSE_Y - RING_12`) | A stone past this line is out of play |
| Button / tee line | `y = 160` (`HOUSE_Y`) | Distance to here decides the scoring |
| House rings | radii 72 / 48 / 24 / 10 | Twelve-, eight-, four-foot and the button |
| Far hog line | `y = 380` (`HOG_Y`) | A stone that stops short of this is swept off |
| Release line | `y = 640` (`RELEASE_Y`) | Every stone is delivered from here, on the centre line |
| Side lines | `x = 0` and `x = 400` | A stone touching a side is out of play |

## Mechanics

### Delivery

A stone leaves the hack at `MIN_SPEED + power * (MAX_SPEED - MIN_SPEED)`
(140–280 px/s), on a heading of `aim` radians either side of the centre line
(clamped to ±0.22 rad). Weight, line and handle are all chosen before the throw
and cannot be changed once the stone is moving — there is no sweeping.

The usable weight band runs from roughly 27 % (just crosses the hog line) to
about 83 % (just stays inside the back line); draw weight to the button sits
near 72 %. Anything outside that band is a wasted stone, which is exactly the
tension the real game has.

Those three numbers are not written down anywhere: `weightGuide()` finds them
the first time the power meter is drawn, by throwing a lone stone at forty
weights through the same physics the game uses and seeing where each one
finishes. The meter then shows the band in green and marks draw weight with a
tick, so a new player can see what the game expects of them without being told.
Change the friction or the release speeds and the guide follows by itself.

### Motion

Every stone integrates with two accelerations:

- **Friction** — a constant `FRICTION` (60 px/s²) deceleration along the
  direction of travel. A stone stops dead once its speed falls below
  `STOP_SPEED`, so the sheet always comes to rest in finite time.
- **Curl** — a constant `CURL_ACCEL` (6 px/s²) *perpendicular* to the direction
  of travel, signed by the stone's handle. Because the acceleration is applied
  across the path rather than along it, the heading rotates as the stone slows
  and the track bends into the characteristic banana curve. An in-turn
  (`handle = +1`) curls right; an out-turn (`handle = -1`) curls left.

Collisions are equal-mass and elastic: two touching stones swap the components
of their velocities along the line of centres, and any overlap is pushed apart
evenly. A dead-weight hit therefore transfers the shooter's speed to the target
and leaves the shooter sitting where it struck, which is what granite on ice
does closely enough to feel right.

### Out of play

- **Side lines and back line** take a stone out the instant it crosses them,
  mid-slide.
- **The hog line** is applied once the sheet is still: anything resting below
  `HOG_Y` is swept off.

### Scoring an end

`scoreList()` is a pure function of a list of stones:

1. Keep the stones in the house — any part of the stone overlapping the
   twelve-foot ring counts, i.e. `distance - STONE_R < RING_12`.
2. If none, the end is **blank** (no points).
3. Otherwise the team owning the closest stone takes one point for each of its
   stones closer than the opponent's nearest in-house stone.

The team that scores throws **first** in the next end — meaning it gives up the
hammer (last stone), which is the real advantage in curling. A blank end leaves
the order unchanged. The computer holds the hammer in end 1.

After `ENDS` (4) ends the higher total wins; equal totals are a tie.

## The computer opponent

Because the physics are pure functions over a list of stones, the CPU can simply
*try* deliveries before making one. `planCpuThrow()` runs a grid of
(weight, line, handle) candidates through `simulateThrow()` — each one a full
simulation on a throwaway copy of the current sheet, collisions and all — and
scores the resulting position with `evaluatePosition()`:

```
value  =  +10 per point the CPU would score  (or -10 per point conceded)
          - (distance of the CPU's best stone from the button) / 100
          + 0.4 per CPU stone still in play
```

This gets takeouts and draws for free: if hitting an opposing shot rock out
scores better than drawing around it, the search finds the hit without any
special-case code.

The chosen plan is then thrown with a small **execution error** drawn from a
seeded LCG, so the computer misses often enough to be beatable and `setSeed(n)`
makes any delivery exactly reproducible.

### Three levels of play

One search, one evaluation, three opponents. A level says how many deliveries
the computer looks at, how cleanly it throws the one it picks, how often it
throws a loose stone on purpose, and how long it takes over it.

| Level | Grid (weights × lines × handles) | Execution error | Loose stones | Think time |
|---|---|---|---|---|
| Novice | 4 × 5 × 2 = 40 | ±7.5 % weight, ±0.040 rad | 35 % of stones | 1.2 s |
| Club | 7 × 7 × 2 = 98 | ±3.5 % weight, ±0.018 rad | never | 0.9 s |
| Championship | 9 × 9 × 2 = 162 | ±1.2 % weight, ±0.006 rad | never | 0.7 s |

A **loose stone** is the novice picking a candidate at random instead of its
best one — it is the difference between a player who cannot find the shot and
one who can see it but cannot always play it, and it makes the novice lose ends
rather than simply miss by a little more.

The level is chosen from the picker under the sheet and kept in
`localStorage` under `curling-level`, so it is still there on the next visit.
Club is the default and plays exactly the game this page always played: the
numbers in its row are the old constants, and because the slip roll is only
taken when a level slips at all, a club delivery draws on the RNG in the same
order it always did.

The whole grid is simulated to rest for every candidate, so the championship
player does about 160 full deliveries in its head before each stone. That is
around a tenth of a second — small enough to hide inside the think time.

## Fitting the screen

Everything above is written in the sheet's own 400 × 700 units. Nothing in the
physics, the scoring or the computer's search knows how big the sheet is on
screen; only three things do.

1. **`fitSheet()`** measures the window and sizes the canvas. It takes the
   window's width and height, subtracts everything that is not the sheet, and
   picks the largest 400 × 700 box that is left, clamped to between
   `MIN_SHEET_W` (180) and `MAX_SHEET_W` (560) units wide. The chrome is
   *measured*, never guessed: `chromeHeight()` walks the children of `.game`,
   skips anything the stylesheet has hidden, adds the grid gaps between the
   ones that are left, and adds the body padding and the canvas border.
2. **`draw()`** sets one transform, `setTransform(viewScale, 0, 0, viewScale,
   0, 0)`, and every drawing routine then paints in sheet units as before. Line
   widths and stone radii scale with it, so the sheet looks the same at any
   size rather than growing hairlines.
3. **`pointerAim()`** maps a mouse or finger back into sheet units from the
   canvas's measured box, so aiming lines up whatever the sheet's size.

`fitSheet()` runs at load, on `resize`, on `orientationchange` and on
`visualViewport` resize, and `canvas.width = w` resets the context, so the
transform is set again on the next frame — which is the one `fitSheet()` asks
for itself.

### Two layouts

The sheet is the tall thing on the page, so where the scoreboard and the
readouts go decides how much height it gets.

| Window | Layout | Sheet at 1280 × 720 |
|---|---|---|
| At least 700 × 440, and no taller than 6/5 of its width | Scoreboard, readouts and help in a column **beside** the sheet | 394 units wide |
| Narrower, shorter, or much taller than it is wide (phones) | Scoreboard above, readouts and help below | 307 units wide |

The aspect-ratio part of that is what decides it on a window that is big but
tall: a 760 × 1200 window stacked gets the full 560 units the cap allows, where
a 250 px panel beside it would leave room for only 456, because height is not
what that window is short of. The panel earns its place only when height is the
binding constraint — which, on a desktop, it usually is:

| Window | Sheet |
|---|---|
| 1920 × 1080 | 560 (the cap), beside the panel |
| 1280 × 720 | 394, beside the panel |
| 1024 × 600 | 325, beside the panel |
| 800 × 600 | 325, beside the panel |
| 900 × 1200 | 560 (the cap), stacked |
| 430 × 780 | 364, stacked |

Both are the same CSS grid with different `grid-template-areas`, so nothing
moves in the markup. The stylesheet owns the decision and publishes it as the
custom property `--panel-w`: 250 px beside the sheet, 0 when stacked.
`fitSheet()` reads that one property to know which sum to do — subtract the
panel from the width, or subtract the chrome from the height — so the CSS and
the JavaScript cannot disagree about which layout is on screen.

### On a phone

`../shared/touch-controls.js` provides the buttons, and it is asked **not** to
do its usual zoom-to-fit (`fit: false`). Its zoom works out a scale from the
size of the page's content, and the content here is the sheet, which sizes
itself from the window — the two would chase each other and settle on a smaller
sheet than either wanted. Instead the page stays at its natural zoom, so the
scoreboard is read at full size rather than at 55 %, and `fitSheet()` reserves
room for the button bar by padding the body with the bar's measured height.

Two further decisions buy the sheet its height on a phone:

- **The buttons are one row, not a d-pad.** `pad: 'leftright'` gives ◀ ▶ for
  the line and ▲ ▼ ride beside Handle and Throw as ordinary buttons. A three-row
  d-pad is 200 px tall on a phone; this bar is about 66 px, and every pixel it
  gives back goes to the sheet. The bar's font size is set to 12 px so all six
  buttons fit across a 390 px screen.
- **The "To throw" readout is hidden** under 560 px, which lets the three that
  are left share one line. The turn is still on screen twice: the scoreboard
  highlights whoever is about to throw, and the aim guide is only drawn on your
  own stone.

Held sideways a phone has no height to give — the sheet would be below its
smallest useful size — so `#rotate-hint` appears and asks for the phone the
right way up. It is a hint only; the game still plays.

The result on an iPhone 13: a sheet 275 px wide and 481 px tall at full zoom,
with nothing to scroll, against 221 × 386 at 55 % zoom on a page that scrolled
before.

## Code structure

`game.js` is a single classic (non-module) script, so every function and piece
of state is a plain global that the Playwright tests can reach — the same
approach Kaboom, Snake and Tetris use in this repo.

| Section | Responsibility |
|---|---|
| Constants | Sheet geometry, physics, match length, the three levels |
| Layout | `px`, `panelWidth`, `chromeHeight`, `reserveTouchBar`, `fitSheet` |
| RNG | Seedable LCG for the CPU's execution error |
| Aim / weight / handle | `setAim`, `setPower`, `setHandle`, `toggleHandle` |
| Stones | `placeStone`, `launchStone`, `throwStone`, `currentTeam` |
| Physics | `integrate`, `resolveCollisions`, `removeOutOfBounds`, `advance` |
| Simulation | `step(dt)` for the live sheet, `settle()` to run a delivery out |
| Scoring | `scoreList`, `scoreEnd`, `shotStone`, `isInHouse` |
| Flow | `startGame`, `endDelivery`, `finishEnd`, `nextEnd`, `gameOver` |
| CPU | `simulateThrow`, `evaluatePosition`, `planCpuThrow`, `cpuThrow` |
| Levels | `levelConfig`, `setLevel`, `loadLevel` |
| Rendering | `weightGuide`, `drawSheet`, `drawStone`, `drawAimGuide`, `predictPath`, `drawPowerMeter`, `draw` |
| Loop & input | `frame`, keyboard and mouse handlers |

### Determinism and testing

Two things make the game testable without fighting the clock:

- **All motion goes through `advance(list, h)`**, which is pure over the list it
  is handed. `step(dt)` drives the live sheet in 1/240 s sub-steps so a fast
  stone can never tunnel through a stationary one, and `settle()` simply runs
  `step()` until the sheet is at rest. Tests call `throwStone(); settle();` and
  read the exact resting position.
- **`setAutoPlay(false)`** detaches the `requestAnimationFrame` loop, so the
  animation and the CPU's think-timer cannot perturb a test that is driving the
  simulation by hand. A few tests turn it back on to check that live play and
  the computer's automatic turn actually work.

The aim guide the player sees is the same physics again: `predictPath()`
integrates a lone ghost stone forward with no other stones on the sheet, so it
shows the curl of the shot but not what it will hit. `weightGuide()` is the
same trick once more, run over forty weights instead of one.

The layout is tested the same way the game is — by measuring, not by eye.
`tests/curling.spec.js` opens the page at four window sizes and asserts that
nothing scrolls in either direction and that the top and bottom of the sheet are
both on screen; it resizes the window and asserts that the sheet follows; and it
reads pixels off the canvas at scaled positions to prove the transform is
applied. `tests/curling.touch.spec.js` does the same on an emulated iPhone, and
asserts the page is *not* zoomed out, that the sheet clears the button bar, and
that the level can be picked with a thumb.

## Controls

| Input | Action |
|---|---|
| ← / → | Aim left / right |
| ↑ / ↓ | More / less weight |
| H | Toggle the handle (in-turn ↔ out-turn) |
| Space | Throw · advance to the next end · start a new game |
| Mouse move | Aim at the pointer |
| Click | Throw at the pointer |
| Level picker | Novice, Club or Championship — remembered for next time |

On a phone, all of it by touch:

| Touch | Action |
|---|---|
| Drag on the ice | Aim |
| Tap the ice | Throw at that line |
| ◀ ▶ | Aim left / right (hold to repeat) |
| ▲ ▼ | More / less weight (hold to repeat) |
| Handle | Toggle the handle |
| Throw | Throw · next end · new game |

## Assumptions

These were decisions taken without a human to ask; the simpler reading won each
time.

- **Branch naming.** The game was first built on the session branch it was
  written in; this round of polish is on `curling-polish`, named after the game
  as the task asks.
- **Four ends, four stones each.** A real game is eight or ten ends of eight
  stones per team. Four ends of four stones keeps a match to a few minutes,
  which suits a browser arcade.
- **No sweeping.** Sweeping would need a second, continuous control during the
  slide. Weight, line and handle at release are the whole game here.
- **The hog rule applies to every stone**, not just the delivered one. In real
  curling a stone knocked back short of the hog line stays in play; here the
  sweep at the end of each delivery removes anything resting short. It keeps
  one rule instead of two and never leaves stones stranded in the approach.
- **No free guard zone.** Guards in the first stones of an end can be taken out
  immediately, unlike the modern five-rock rule.
- **Stones are equal-mass and collisions are perfectly elastic**, with no spin
  transfer between stones and no loss of energy on impact.
- **Out of play is judged on the stone's centre for the back line** and on the
  stone's edge for the side lines — the simplest checks that look right.
- **A tied match is a tie**, with no extra end.
- **The curl acceleration is constant.** Real stones curl hardest as they slow;
  a constant sideways acceleration already produces a curved track and is one
  line of physics instead of a tuned curve.
- **Three levels, not a ladder.** Curling is a match against one opponent, so
  the levels are three opponents to choose between rather than stages to work
  through. Club is the default and is the game this page played before.
- **The level is remembered, the score is not.** `localStorage` keeps the level
  so the picker is where you left it; there is still no saved best score,
  because a curling result is a match score, not a high score. Where storage is
  refused (private browsing) the choice simply lasts for the visit.
- **The sheet keeps its 400 × 700 shape at every size** rather than, say, a
  shorter sheet on a phone. A shorter sheet would be a different game — the
  weights that draw to the button would change — so the sheet is only ever
  scaled, never reshaped.
- **The sheet never grows past 560 units wide.** Beyond that a 27-inch screen
  would hand you a sheet of ice taller than the window is wide, with nothing
  gained but empty margins.
- **Below 180 units wide the sheet stops shrinking** and the page is allowed to
  overflow instead. A sheet smaller than that cannot be aimed at, so overflowing
  is the more honest failure — and the only place it happens is a phone held
  sideways, which is told to turn upright.
- **The turn readout goes, not the scoreboard**, when a phone is too narrow for
  both. The scoreboard carries the score, which cannot be worked out by looking
  at the ice; whose stone it is can be.
- **The computer's levels differ in search and execution, not in strategy.**
  All three share one evaluation function, so the championship player wants the
  same things the novice does and is simply better at getting them.
- **No theme.** Most games in this collection carry a Christian theme, but the
  repository's own guidance leaves sports unthemed where a theme would only be
  decoration, and curling is a sport played straight.
