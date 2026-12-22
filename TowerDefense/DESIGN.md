# Tower Defense — Design

## Concept

A single-screen, grid-based tower defense game on an HTML5 canvas. Waves of
creeps walk a fixed, winding path from the left edge of the map to the right
edge. The player spends gold to build towers on the grass beside the path;
towers automatically acquire and shoot creeps that come into range. Every creep
that reaches the exit costs a life. Survive all **20 waves** to win; lose all 20
lives and the game is over.

The game is deliberately deterministic — there is no randomness anywhere in the
simulation — so both the player and the Playwright tests get reproducible
results from the same inputs.

Everything is plain HTML, CSS and one classic (non-module) `game.js`, so the
game state is reachable from the tests as globals and `index.html` runs straight
from the file system with no build step.

## Board

- The simulation always works in **logical pixels**: a 640 × 480 map of 32 px
  cells, 20 columns by 15 rows. Nothing in the rules knows how big the board is
  on screen.
- `fitBoard()` picks the largest board that fits the window, between 260 and
  960 CSS pixels wide, and keeps the grid's 4:3 shape. `applyBoardSize()` sets
  the `--board-w` / `--board-h` custom properties the stylesheet lays everything
  out from, sizes the canvas backing store by the device pixel ratio, and
  records `VIEW.scale` — backing-store pixels per logical pixel.
- `draw()` begins with `ctx.setTransform(VIEW.scale, 0, 0, VIEW.scale, 0, 0)`,
  so every drawing routine still works in 640 × 480 coordinates, and
  `canvasCell()` maps a pointer back through the canvas's bounding box. A click
  therefore lands on the same cell at every size.
- Width is measured from the window, never from the shrink-to-fit card, so the
  board can grow again and not only shrink. Height is measured from the real
  chrome around the board (HUD, wave name, aim bar, palette, help, and the
  padding the shared touch bar reserves). That chrome can re-wrap as the board
  changes size, so the fit makes a few passes that only ever shrink, which
  always lands on a size that fits; the next call starts from the top again.
- It refits on `resize`, `orientationchange`, a `visualViewport` resize, and
  through a `ResizeObserver` on the body — that last one catches the shared
  touch layer adding its button bar after load.

### The road

The creep path is derived from a fixed list of axis-aligned waypoints in grid
coordinates:

```
(-1,2) → (4,2) → (4,6) → (10,6) → (10,2) → (15,2) → (15,10) → (6,10) → (6,13) → (20,13)
```

The first and last sit just off the map so creeps walk in from the left edge and
out through the right edge. Every cell the path crosses is a road tile. Road
tiles cannot be built on; every other in-bounds cell can hold exactly one tower.

## Towers

| Tower  | Key | Cost | Range (cells) | Damage | Cooldown | Special             |
|--------|-----|------|---------------|--------|----------|---------------------|
| Arrow  | 1   | 20   | 2.6           | 6      | 0.50 s   | fast single target  |
| Cannon | 2   | 45   | 2.2           | 14     | 1.60 s   | 1-cell splash       |
| Frost  | 3   | 35   | 2.4           | 3      | 0.90 s   | slows target to 45% for 1.5 s |

- Towers target the creep in range that is **furthest along the path** (the one
  closest to leaking), which is the standard and most useful default.
- Shots are travelling projectiles (420 px/s) that home on their target. If the
  target dies in flight the projectile is discarded, except cannon shells, which
  still explode at the target's last known position.
- Clicking an existing tower upgrades it. Levels go **1 → 5**; each upgrade
  costs the tower's base cost, multiplies damage by 1.6 and adds 0.3 cells of
  range, so a fully upgraded arrow tower costs 100 gold in total and hits for
  39 instead of 6. Little gold pips under the tower show its level.
- Slow effects do not stack; a fresh frost hit refreshes the timer.

## Creeps

Each creep is the wave's base creep scaled by its type:

| Type   | HP    | Speed | Bounty | Lives if it leaks | Looks like      |
|--------|-------|-------|--------|-------------------|-----------------|
| Grunt  | ×1    | ×1    | ×1     | 1                 | yellow, medium  |
| Runner | ×0.55 | ×1.75 | ×1     | 1                 | green, small    |
| Brute  | ×2.8  | ×0.72 | ×2     | 2                 | red, large      |
| Boss   | ×10   | ×0.6  | ×10    | 5                 | pink, largest   |

The base creep of wave `w` has `round(18 × 1.25^(w-1))` HP, walks at
`1.5 + 0.045(w-1)` cells/s and pays `2 + ceil(0.75w)` gold and the same in
score.

## The twenty waves

`waveComposition(w)` is a pure function of the wave number, so the campaign is
the same every time it is played:

- `4 + 2w` creeps, i.e. 6 on wave 1 and 44 on wave 20.
- Waves 1–2 are grunts only; from wave 3 every third creep is a runner; from
  wave 6 every fifth is a brute; from wave 12 a second brute joins every five.
- A boss closes waves 5, 10 and 15, and **two** bosses close wave 20.
- Creeps arrive every `max(0.35, 0.7 − 0.02(w−1))` seconds, so a wave of 44 is
  not a four-minute trickle.

Every wave has a name — `WAVE_NAMES`, from *First Scouts* to *The Great Host* —
shown under the HUD and in the build-phase banner across the board, so the climb
to wave 20 has landmarks.

| Wave | Name | Wave | Name |
|---|---|---|---|
| 1 | First Scouts | 11 | Thunder Run |
| 2 | Stragglers | 12 | Iron Line |
| 3 | Swift Runners | 13 | Shield Wall |
| 4 | Gathering Pack | 14 | Relentless Tide |
| 5 | Captain's Guard | 15 | Grand Captain |
| 6 | Heavy Column | 16 | Endless Column |
| 7 | Split Advance | 17 | Storm Front |
| 8 | Long March | 18 | Final Muster |
| 9 | Night Push | 19 | Last Charge |
| 10 | Siege Captain | 20 | The Great Host |

## Economy and flow

- Start with 100 gold, 20 lives, wave 1 of 20.
- `idle` → press Space / Start ⇒ `running` with `waveActive = false`. In that
  build phase the player places towers, then presses Space (or *Send Wave*) to
  release the wave.
- A wave is cleared when the spawn queue is empty and no creeps remain. Clearing
  pays a `20 + 5·wave` bonus and returns to the build phase for the next wave.
- Clearing wave 20 ⇒ `won`. Lives reaching 0 ⇒ `over`. `P` toggles `paused`, and
  so does hiding the tab — a wave should not march on with nobody watching.
- `F` (or the ▶ 1× button) toggles **fast forward**. It scales time, not the
  rules: `step()` multiplies its `dt` by `speedMult`, and every rate in the game
  is per second, so a 2× step is exactly two 1× steps. Twenty waves are a lot of
  walking at 1×.
- Score = bounty from kills + wave-clear bonuses + a 25/life survival bonus on a
  win. The best score is kept in `localStorage` under `tower-defense-best`.

### Balance

The curves were tuned against three scripted playthroughs, which run as tests:

- A **careful player** — ten towers quickly, then upgrades on the best-covered
  cells, up to about 45 towers — clears wave 20.
- A **middling player** who builds half as many and upgrades less dies somewhere
  around waves 18–19.
- A **careless player** who sprinkles six cheap towers in scan order dies around
  wave 7.

The player's income grows roughly with the square of the wave number while creep
HP grows geometrically at 1.25, which is what makes the last five waves the real
game: by then nothing less than a wall of upgraded towers holds the road.

## Controls

| Input                 | Action                                        |
|-----------------------|-----------------------------------------------|
| `Space`               | start game / send next wave / play again      |
| `1` `2` `3`           | select Arrow / Cannon / Frost tower           |
| Left click on grass   | build the selected tower                      |
| Left click on a tower | upgrade it (up to level 5)                    |
| `F`                   | fast forward (2×) on and off                  |
| `P`                   | pause / resume                                |
| `R`                   | restart                                       |
| Mouse move            | highlight the hovered cell with a range preview |

### On a phone

The shared `touch-controls.js` layer adds Restart, ▶▶ and ❚❚ buttons and
rewrites the keyboard wording. Building needs more than that: a cell is about
18 CSS pixels across on a phone, far smaller than a fingertip, and a mis-tap
would spend gold in the wrong place.

So on a coarse pointer (`isCoarsePointer()`, which `?touch=1` and `?touch=0`
force either way) a tap **aims** instead of building. The aimed cell is marked
with a dashed box and its range preview, and the **aim bar** under the board
says what Build would do there — *Build Cannon — 45g*, *Upgrade Arrow to ★★★ —
20g*, *Road — no building here*, or the same with *(not enough gold)*. Tapping
the same cell again, or the Build button, commits; ✕ clears the aim. A mis-tap
costs nothing but a second tap.

The bar stays in the layout for the whole game rather than appearing with the
aim, because a bar that came and went would shift the board under the finger
that is aiming.

A narrow window also drops the title, shrinks the stats, puts the three tower
buttons on one row and gives every button a 44 px touch target. A short, wide
window — a phone held sideways — moves the HUD, the aim bar and the palette into
a column beside the board, which roughly triples the board over stacking them
above and below it.

## Code structure

Written as one classic (non-module) script, like the other games in this repo,
so the tests can reach state and helpers as plain globals.

- `game.js`
  - **Geometry**: `WAYPOINTS`, `buildPath()` (waypoints → pixel polyline plus the
    set of road cells), `isOnPath`, `isBuildable`, `towerAt`.
  - **View**: `VIEW`, `applyBoardSize()`, `fitBoard()`, `scheduleFit()`,
    `canvasCell()`.
  - **Towers**: `TOWER_TYPES` table, `placeTower(col,row,type)`,
    `upgradeTower(col,row)`, `towerDamage`/`towerRange` (level-aware).
  - **Creeps**: `CREEP_TYPES`, `creepHp`/`creepSpeed`/`creepBounty`/`creepCount`,
    `waveComposition(w)`, `spawnCreep(opts)`, `advanceCreep`, `damageCreep`,
    `killCreep`, `leakCreep`.
  - **Simulation**: `step(dt)` — spawn queue, creep movement, tower firing,
    projectile travel, wave completion. `step` is the single entry point used by
    both `requestAnimationFrame` and the tests, and it is sub-stepped at 1/120 s
    so results do not depend on frame rate.
  - **Flow**: `startGame`, `startWave`, `completeWave`, `winGame`, `endGame`,
    `togglePause`, `setSpeed`/`toggleSpeed`.
  - **Aiming**: `selection`, `buildAction()`, `updateBuildBar()`,
    `confirmSelection()`, `clearSelection()`, `actOnCell()`.
  - **Rendering**: `draw()` paints grass, road, towers, creeps with HP bars,
    projectiles, the hover/aim preview and the build-phase banner. Rendering
    never mutates game state.

## Tests

`tests/tower-defense.spec.js` runs on desktop Chromium and
`tests/tower-defense.touch.spec.js` on an emulated iPhone 13. Together they
cover the map, building and upgrading, every creep type, combat, the twenty
waves, winning and losing, the HUD, the responsive board at four window sizes,
fast forward, the aim-and-build flow on a touch screen, and the three scripted
playthroughs that pin the balance.

```powershell
npx playwright test TowerDefense/tests/
```

## Assumptions

These are the judgement calls made without further input; the simpler reading
was taken each time.

1. **One fixed map.** No map editor, no procedural layouts, no maze-building
   (towers never block the path), so pathfinding is a static waypoint list
   instead of a per-frame A*. "More levels" is read as a longer campaign with
   more varied creeps, not as more maps.
2. **Three tower types, five levels.** The upgrade ladder grew from three levels
   to five to give the gold of the late waves somewhere to go. There is still no
   tower selling — an upgrade is the only thing clicking a built tower does.
3. **Fixed 20-wave campaign** with a definite win state, rather than an endless
   survival mode, so "polished and complete" has a clear meaning.
4. **Deterministic simulation.** No RNG in spawning, targeting or damage; wave
   composition is a pure function of the wave number. Only decorative hit
   particles use `Math.random`, and they are never read by game logic.
5. **Targeting rule.** "Furthest along the path" is used rather than nearest or
   lowest-HP, and it is not player-configurable.
6. **Damage is applied on projectile impact**, not at the moment of firing, so
   overkill is possible; this is normal for the genre and keeps the visuals
   honest.
7. **Score, not wave, is the persisted "best"**, matching the other arcade games
   in this repo which store a single best score in `localStorage`.
8. **The game keeps its name and its generic theme.** Several games here carry a
   Christian theme, but this was a polish pass: the brief was a board that fits
   any screen and a longer campaign, and renaming the game would have meant a
   new folder, a new catalogue entry and a broken link for anyone who had
   bookmarked it. The gameplay and the controls are unchanged apart from the
   additions above.
9. **A phone held sideways is supported but not preferred.** Portrait gives the
   bigger board because the map is only 4:3; landscape is laid out as well as it
   can be rather than refused.
