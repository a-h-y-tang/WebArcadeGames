# Turbo Racer — Design

## Concept

Turbo Racer is a top-down racing / dodging arcade game. You drive a car up a
four-lane highway that scrolls beneath you while slower traffic streams down
from the top. Steer left and right to weave through the gaps.

The drive is split into **twelve stages** — named stretches of road, each a
fixed distance long. Clear a stretch and the next one opens, longer and
quicker than the last. Finish all twelve and the drive is complete. You carry
**three lives**: a collision costs one, and the car blinks for a moment while
it rejoins the traffic. Lose all three and the run is over.

It fills a niche not yet covered by the repo's other games: a continuous,
reflex-based "avoid the obstacles" racer with a staged difficulty ramp and a
win state at the end of it.

## Mechanics

### Geometry and the world grid

All game logic — car positions, speeds, collisions — is expressed in a fixed
**world grid of 400 × 600 units**, whatever size the canvas happens to be
drawn at. Nothing in `step(dt)` knows about pixels on screen.

- **The road** occupies the centre of the world (`ROAD_LEFT`..`ROAD_RIGHT`),
  flanked by grass verges. It is divided into `LANES` (4) equal lanes. Dashed
  lane markings scroll downward to sell the sense of speed.
- **The player car** sits near the bottom. It only moves horizontally; vertical
  motion is faked by scrolling the world. Its x-position is clamped to the road.
- **Traffic** spawns at the top, one car at a time, in a randomly chosen lane.
  Each enemy car drifts downward at the road's scroll speed plus a small
  per-car offset, so faster cars appear to be overtaken. Cars that leave the
  bottom of the screen are recycled.
- **Collision** is axis-aligned bounding-box overlap between the player car and
  any enemy car, shrunk by `HIT_INSET` on each side so a near-miss that only
  clips the rounded corners is forgiven.

### The twelve stages

`STAGES` is a plain table, one row per stretch of road:

| Field | Meaning |
|---|---|
| `name` | The stretch's name, shown under the HUD |
| `dist` | Units of road to cover to clear the stretch |
| `from` | Scroll speed (units/ms) at the start of the stretch |
| `to` | Scroll speed at the end of it |
| `spawn` | Spawn interval (ms) at the start of the stretch |

Within a stretch the scroll speed is interpolated linearly from `from` to `to`
by `stageProgress()` (0 → 1), so each stretch starts at the pace the last one
finished at and keeps accelerating. The spawn interval shrinks in proportion
to the speed, so traffic gets denser as well as faster. The twelve rows run
from a gentle 0.22 units/ms up to the 0.70 cap, and from 2200 units of road up
to 6600 — a little under 53,000 units in all, or roughly two minutes of clean
driving.

`stageDistance` counts the road covered inside the current stretch. When it
reaches `dist`:

- the stretch is banked (`STAGE_BONUS × stage number` added to the score),
- `stage` advances, `stageDistance` resets, traffic is cleared off the road so
  the new stretch always opens with a clean gap,
- a short **stage banner** (`BANNER_MS`, 2 s, fading over its last half
  second) names the new stretch over the top of the road,
- and on clearing the twelfth stretch the state becomes `won` instead.

### Lives

A collision costs a life rather than ending the run outright:

- `lives` starts at `START_LIVES` (3).
- On a hit the car is returned to the middle of the road, every enemy within
  `CLEAR_RADIUS` of it is removed so it does not die again instantly, and
  `invuln` is set to `INVULN_MS` (1600 ms). While `invuln > 0` collisions are
  ignored and the car is drawn blinking.
- When the last life goes the state becomes `gameover`.

### Scoring

The score is the road covered (1 point per `SCORE_UNIT` of 20 units) plus the
stage-clear bonuses. `roadPoints` remembers how many points the distance has
already paid out, so the two sources add up without either resetting the other.
The best score is persisted to `localStorage`.

### Frame-rate independence

Like the other games in this repo, all motion is expressed in
units-per-millisecond and integrated by a single `step(dt)` function. The
render loop calls `step` with the real elapsed time; the Playwright tests call
`step` directly with fixed `dt` values, so the simulation is fully
deterministic and testable without relying on wall-clock timing.

### Seeded RNG

Lane selection and spawn-interval jitter use a self-contained `mulberry32`
seeded RNG (`seedRng`/`rand`), reseeded at the start of every game. This keeps
traffic patterns reproducible for tests.

## Fitting any screen

`fitRoad()` sizes the canvas to the largest 400 × 600 box that fits the window,
in the style used by Curling and Sparrow's Garden:

1. Everything stacked around the road — body padding, the title, the HUD, the
   stage name, the buttons and the hint line — is **measured**, not guessed, by
   `chromeHeight()`.
2. The road gets whatever width and height are left, keeping its 2:3 aspect
   ratio, clamped to `MIN_VIEW_W`..`MAX_VIEW_W` (170..440).
3. The canvas **backing store** is set to that pixel size (so the road is drawn
   crisply, not stretched), and `ctx.setTransform(viewScale, 0, 0, viewScale,
   0, 0)` maps the 400 × 600 world onto it. No drawing code and no game logic
   has to know the scale.
4. `--view-w` is published on the wrapper so the overlay's text scales with the
   road instead of spilling out of it.

### Two layouts

A short, wide window is the awkward case: the road is 2:3 and has only the
window's height to grow into, so stacking the HUD on top of it leaves it tiny.
There the stylesheet switches `#container` to a grid, with the title, HUD,
stage name and buttons in a column **beside** the road and the road spanning
the full height.

`--panel-w` is the single source of truth for that switch: the media query
sets it, and `panelWidth()` reads it back, so `fitRoad()` knows to subtract a
column from the width and to stop subtracting furniture from the height. The
threshold is `(orientation: landscape) and (max-height: 760px)`, measured in
CSS pixels of the *layout* viewport — which the shared touch layer widens on a
phone, so an iPhone 13 held sideways reports roughly 1150 × 530 and is caught
by the same rule as a shallow desktop window.

The narrow breakpoint (≤ 460 px) only trims the furniture: smaller title,
tighter stat cards, smaller hint.

### Keeping up with the window

`fitRoad()` re-runs on `resize`, on `orientationchange` and on `visualViewport`
resize. Two things change the layout without firing any of those: the shared
touch layer reserves room for its button bar by padding the body, and a phone's
address bar slides in and out. So the render loop also calls `maybeFit()`,
which re-measures at most every 250 ms and only re-fits when the window size or
that padding has actually changed.

## Controls

| Input | Action |
|---|---|
| ← / A | Steer left |
| → / D | Steer right |
| Drag / swipe on the road | Steer the car towards your finger or pointer |
| Space / ↑ / any steer key | Start (from the title, game-over or finish screen) |
| P | Pause / resume |
| R | Restart |

A **Start** button sits on the overlay and **Pause**/**Restart** buttons sit
under the road, so the whole game is playable with a pointer alone.

On a phone the shared touch layer (`../shared/touch-controls.js`) draws a
left/right pad and a pause button, and the keyboard wording on screen is
rewritten to name the buttons instead. Dragging on the road steers directly,
which is the quicker of the two on a touch screen.

### Drag steering

`pointerdown` on the canvas remembers the pointer (`dragPointerId`) and the
world x under it (`dragTargetX`); `pointermove` updates the target while that
same pointer is held. In `step(dt)` the car eases towards the target at
`PLAYER_SPEED`, snapping to it when it is within one step's reach, so the car
never jitters around the finger. Releasing the pointer clears both and hands
control back to the keys.

Losing a life clears the target but **not** `dragPointerId`: a finger still
resting on the road keeps its hold on the car, which would otherwise go dead
until the player lifted and pressed again. It is pointed at the middle of the
road, where the car has just reappeared, rather than back where it was.

Converting a page coordinate to a world one is
`(clientX - rect.left) / rect.width * WIDTH`, read from the canvas's own box,
so it is correct at every canvas size.

## States

`idle` → `running` → (`gameover` | `won`), with `paused` reachable from
`running`. The overlay is visible in every state except `running`.

## Assumptions

These choices were made where the brief was open-ended; the simpler option was
taken each time:

- **No Bible theme.** `CLAUDE.md` asks for a wholesome Christian theme
  "wherever a game can sensibly take one", and allows sports to stay unthemed
  "when a theme would only be decoration". Motor racing is in that group: a
  scriptural retelling laid over a highway dodging game would be decoration
  only, and risks the kind of gospel-as-a-prize framing the same file warns
  against. The twelve stretches are named after ordinary, wholesome country
  roadscape instead — Morning Mist, Cedar Pass, Harvest Flats and so on — and
  the game stays clean, calm and family friendly: no crashes dwelt on, no
  wreckage, no stakes beyond the score.
- **Free horizontal steering** (clamped to the road) rather than discrete
  lane-snapping — smoother and simpler to reason about for collisions.
- **One enemy spawned per spawn event**, never a full row, so a survivable gap
  always exists; the game can't create an unavoidable wall.
- **Distance-based scoring** plus a flat per-stage bonus, rather than counting
  overtaken cars — a single accumulator is simpler and monotonic.
- **Twelve stages and then a win**, rather than endless play. The stage table
  is the one place difficulty lives, so it is easy to retune.
- **Lives are not refilled** between stages. Three for the whole drive keeps
  the twelve stretches meaningful without an extra economy to explain.
- **No audio** — consistent with the repo's other games and keeps tests
  headless-friendly.
- **World grid stays 400 × 600** even though the canvas is now any size, so the
  existing tests, the collision maths and the stage table are all unchanged by
  how big the window is.

## Files

| File | Purpose |
|---|---|
| `index.html` | Markup: canvas, HUD, stage name, overlay, controls, rules |
| `style.css` | Layout, theming and the responsive breakpoints |
| `game.js` | All game logic: stages, `step`, `fitRoad`, rendering, input |
| `tests/turboracer.spec.js` | Playwright test suite (desktop) |
| `tests/turbo-racer.touch.spec.js` | Playwright test suite (phone) |
