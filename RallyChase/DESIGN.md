# Rally Chase — Design

## Game concept

A top-down, scrolling maze-driving game. You drive a donkey cart along walled
desert roads that are larger than the screen, gathering the ten banners of one of
Israel's twelve tribes while raiders on camels hunt you. The view scrolls to
follow the cart, and a map shows the whole circuit at once: the banners you have
not taken, the raiders closing in, and where you are between them.

**Theme.** In the wilderness each tribe camped "by his own standard, with the
banners of their fathers' houses" (Numbers 2:2), and raiders of Amalek fell on
the stragglers at the rear (Deuteronomy 25:17-18). To *rally* is to gather to a
banner, so the name stayed. Banners being scattered and fetched by cart is the
game's own invention, not something the Bible tells. The tribes, their order and
the side of the camp each one had are from Numbers 2. The banner colours are the
game's own.

Two things separate it from a plain chase: **water** and **dust**. Water runs down
the whole time, and running out does not end the run, it only makes the cart slow.
The only defence is a cloud of dust: any raider that rides into it is lost for a
few seconds. Dust costs water, so every escape is paid for out of the same supply
that keeps you fast.

The code keeps the names the game was first written with:

| In the code | In the game |
|---|---|
| `car`, `fuel`, `smoke` | cart, water, dust |
| `flags`, `special`, `fuel` flag | banners, gold banner, water |
| `enemies`, `spun` | raiders, lost in the dust |
| `drawRadar()` | the map panel |

## World geometry

Everything is derived from a square grid, so the layout is easy to reason about
and to assert on in tests.

| Constant | Value | Meaning |
|---|---|---|
| `CELL` | 40 px | one grid cell |
| `COLS` × `ROWS` | 21 × 15 | grid size |
| `WORLD_W` × `WORLD_H` | 840 × 600 px | the whole circuit |
| `VIEW_W` × `VIEW_H` | 560 × 480 px | the scrolling window onto the circuit |
| `RADAR_W` | 160 px | map panel beside the view in a wide window |
| `STRIP_H` | 104 px | map strip above the view in a tall window |
| `CANVAS_W` × `CANVAS_H` | 720 × 480 or 560 × 584 | the board in game units |

The world is wider *and* taller than the view, so the camera scrolls on both
axes. It centres on the car and is then clamped to the world, so the view never
shows anything outside the circuit.

### The circuit

The maze is generated from a rule rather than hand-drawn, which keeps it
compact and guarantees it is fully connected:

1. The outer ring of cells is wall.
2. An interior cell is wall when **both** its column and its row are off the
   3-grid (`col % 3 !== 0 && row % 3 !== 0`). That leaves open corridors along
   every third column and every third row — a lattice of 2×2 blocks, which is
   the classic rally-maze look.
3. A seeded random pass then opens about one in eight of the remaining wall
   cells, carving alcoves and short dead ends for variety.

4. From the second stage on, `closeRoads()` blocks some of the roads between
   crossings (`closed` in the stage table). A road is only blocked if every
   crossing keeps at least two ways out and all of them stay joined up, so there
   is never a crossing where the cart can be cornered. Any alcove this cuts off
   is filled in.

Every open cell is therefore reachable from every other one. The random numbers
are seeded from the stage, so every run of a given stage is identical, which is
what makes the tests deterministic.

## Mechanics

### Driving

Cars move along corridors like maze-game pieces rather than like free bodies:
they travel between cell centres, and a turn only takes effect at a centre. A
steering input is remembered as a *want* direction and applied at the next
centre where that direction is open, so you can set up a turn early instead of
having to hit the corner frame-perfectly. Reversing is the exception — it is
allowed anywhere in a corridor, and simply swaps the car's target back to the
cell it came from. Driving into a wall stops the car at the centre in front of
it; it keeps its heading, so releasing into an open direction sets off again.

### Banners

Ten banners stand on open cells, never within two cells of the start.

| Banner | Effect |
|---|---|
| tribe's colour (8 of them) | 100 points × the current multiplier |
| gold, marked ×2 (1) | scores, then **doubles** the multiplier (capped at ×4) |
| water drop (1) | scores, and gives back 40 units of water |

The three differ in shape as well as colour, on the road and on the map. The
multiplier starts at ×1 each stage. Taking all ten clears the stage and pays 10
points per unit of water left. If a raider reaches the cart on the very step the
last banner is taken, the banner wins.

### Water

The cart carries 100 units and uses 2.2 a second, about 45 seconds of driving.
Running dry drops the cart to 55% speed, slower than the raiders. Water only runs
down while the game is running.

### Dust

A cloud costs 6 water and lasts 4 seconds. Any raider whose centre comes within
24 px is lost for 3 seconds: it stops, cannot hurt you, and is worth 200 points.
One cloud can catch several raiders, but each only once. A lost raider is drawn
faded and trembles for the last 0.6 s before it rides again. With less than 6
water the key does nothing, and holding it down raises one cloud, not a stream.

### Raiders

They use the same corridor movement as the cart and choose a direction at every
cell centre: of the open ways, never straight back unless it is a dead end, the
one that ends nearest their goal (`chaseTarget()`), with a fixed tie-break order.

- **Goal.** Normally the cart. From the fourth stage on, one raider in three (the
  ones in black) aims three cells ahead of it instead, so they do not all ride in
  one line.
- **Rhythm.** They hunt for `HUNT_TIME` (9 s), then lose the trail and head back to
  where they started for `LOST_TIME` (4 s), and so on. The view says so.
- **Riding out.** Three set off together. Each one after that waits `RIDE_GAP`
  (5 s) longer.
- **Head start.** For 1.5 seconds after every start and respawn nobody rides and
  the view shows the tribe's name and `GET READY`.
- **Speed.** `84 + 2.4 × (stage − 1)` px/s, which reaches the cap (92% of the
  cart's speed) on the twelfth stage.

### The twelve stages

`STAGES` is a plain table in the marching order of Numbers 2. Each side of the
camp has its own country and time of day (`LANDS`).

| # | Tribe | Side | Raiders | Roads blocked | | # | Tribe | Side | Raiders | Roads blocked |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Judah | east | 3 | 0 | | 7 | Ephraim | west | 5 | 5 |
| 2 | Issachar | east | 3 | 2 | | 8 | Manasseh | west | 5 | 6 |
| 3 | Zebulun | east | 4 | 3 | | 9 | Benjamin | west | 5 | 6 |
| 4 | Reuben | south | 4 | 3 | | 10 | Dan | north | 5 | 7 |
| 5 | Simeon | south | 4 | 4 | | 11 | Asher | north | 6 | 7 |
| 6 | Gad | south | 4 | 5 | | 12 | Naphtali | north | 6 | 8 |

`level` is the stage being played, `chosen` the one the next game starts with, and
`unlocked` the furthest opened. Only `unlocked` is saved (`rallychase-unlocked`).
Losing lines up the same tribe again. Clearing the twelfth ends the journey
(`won`) and lines up the first.

**Balance.** A scripted driver that plans around the raiders and reacts every 0.1
to 0.25 s played 60 games of each stage. It shows the shape of the curve, not how a
person will do. Share of games in which it cleared the stage with three lives:

| Stage | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Before | .82 | .90 | .28 | .03 | .83 | .08 | .25 | .00 | .17 | .33 | .02 | .33 |
| Now | 1.0 | .97 | .97 | .80 | .92 | .70 | .58 | .65 | .40 | .35 | .25 | .33 |

Before, some layouts were close to impossible while later ones were easy. The
`seed` column swaps in a fairer circuit for seven of the stages.

### Lives and levels

Touching an active raider (within 28 px) costs a life. The circuit is not reset:
banners already gathered stay gathered. The cart and the raiders return to their
starting cells, the water is refilled, and play resumes after a short pause. A
direction pressed during that pause is kept. Out of lives ends the run. The best
score is kept in `localStorage` under `rallychase-best`, and is saved at every
crash and cleared stage, not only at the end.

## Controls

| Input | Action |
|---|---|
| `←` `→` `↑` `↓` / `W` `A` `S` `D` | steer; `←` `→` choose a tribe between games |
| `Space` | raise dust; start; resume |
| `Enter` | start; resume |
| `P` | pause / resume |

On a phone: a d-pad, **Dust** and **❚❚**, or swipe on the road. A swipe steers as
soon as the finger has moved 20 px, without waiting for it to lift.

## Fitting any screen

`fitBoard()` works out the scale for two layouts, map beside the road (720×480)
and map above it (560×584), and uses whichever is larger. `draw()` then applies
that scale as one transform, so the game itself always works in the same units.
The canvas is backed by real device pixels, so it is sharp on a phone.

The touch layer normally zooms the page out to fit. This game turns that off
(`fit: false`) and makes room itself: a strip along the bottom when upright, the
space either side when sideways. `maybeFit()` compares a small key every frame,
because the buttons appearing and a phone's address bar sliding away do not
reliably send a resize event.

## Code layout

`RallyChase/` holds a plain static page — no build step, no modules, no
dependencies:

- `index.html` — HUD, canvas, overlay, help text.
- `style.css` — desert-evening palette shared by the HUD and the overlay.
- `game.js` — the whole game as top-level `var`/`function` declarations, which
  puts them on `window` so the Playwright specs can call them directly.
- `tests/rallychase.spec.js`, `tests/rally-chase.touch.spec.js` — the desktop and
  phone Playwright suites.

`game.js` is organised as: constants → maze generation → entity movement →
`step(dt)` → `draw()` → input wiring → animation loop. The animation loop only
ever calls `step(dt)` and `draw()`, and `step` is a pure function of the world
state plus `dt`, so the specs can drive the simulation frame by frame with
`step(1/60)` instead of waiting on wall-clock time. Test-only seams are kept to
a small, named set: `placeCar`, `spawnEnemy`, `collectAllFlagsForTest` and the
`enemySpeed`/`enemyCount`/`carSpeed` helpers.

## Bugs fixed

Each has a test that failed on the old code.

1. **Driving through walls.** Reversing twice between two crossings sent the car
   away from its target cell, so it never arrived and drove out of the world.
   `tryReverse()` now works out which of the two cells lies ahead.
2. **Pursuers leaving the road.** One caught by smoke between two cells forgot where
   it was going and could set off sideways. It now keeps its target.
3. One puff could score the same pursuer twice, as it outlasts the spin.
4. A pursuer arriving on the same step as the last flag cost a life, or the game.
5. Holding Space emptied the tank in a stream of puffs.
6. Mashing Space at the end of a run skipped the result screen.
7. Ctrl+D, Ctrl+S, Ctrl+P and Alt+← were taken by the game.
8. A direction pressed while waiting to respawn was forgotten.
9. Hiding the tab did not pause.
10. The best score was lost if the page was closed before game over.

## Assumptions

From the polish pass:

- **Theme.** `CLAUDE.md` prefers a Christian theme where a game can take one. This
  one was already about gathering flags, so the twelve tribes' banners fit without
  touching the rules. It also sets the game apart from Rocks of the Wild Goats (once Rally-X) in this collection.
- **Name and ids unchanged.** Folder, title, storage key and catalogue id stay, so
  links and saved best scores still work.
- **Twelve stages and an ending** replace endless levels. The pursuers' speed used
  to stop rising after level 5 in any case.
- **Starting later keeps the same best score.** A run may start from any opened
  tribe, with a score of 0. There is one best score, not one per stage.
- **Nobody is hurt.** Raiders lose their way in the dust, and a caught cart is sent
  back to the start.

From when the game was first built (in its original wording):

- **Branch naming.** The brief asks for a branch named after the game
  (`rally-chase`), while the session's standing instructions designate
  `claude/loving-euler-mnkh9y` as the branch to push to. The work is done on a
  local `rally-chase` branch and pushed to the designated remote branch, which
  satisfies both without pushing anywhere unauthorised.
- **Original game, familiar formula.** The brief asks for a novel game, not a
  novel *genre*. This is an original implementation of the flag-collecting
  maze-chase formula — no assets, code or level data are taken from any existing
  game.
- **Flags persist through a death.** Losing a life could reasonably reset the
  circuit. Resetting it makes a long level punishing to the point of being
  unfun, so collected flags stay collected; only positions and fuel reset.
- **The pursuers hold at the start.** A 1.5-second hold after every start and
  respawn was added after play-testing showed a bot being converged on within
  four seconds of spawning. The alternative — spawning the pursuers further
  away — does not help on a circuit this size.
- **An empty tank is not death.** The simpler reading of "fuel" would be that
  running out ends the life. Slowing the car instead keeps the player in the
  game and makes fuel a pressure rather than a timer.
- **Smoke lingers, and is not consumed.** A puff keeps working for its full 4
  seconds and can spin more than one pursuer, rather than being spent on the
  first contact.
- **Fixed pursuer count per level.** The count comes from the stage table. The later
  ones now set off one at a time, on a clock that only `step(dt)` advances, so the
  simulation is still deterministic.
- **Deterministic circuits.** Maze and flag layout come from a seeded PRNG keyed
  on the level number, not `Math.random()`, so a level always looks the same.
  This is what lets the specs assert on layout at all.
- **Radar shows everything.** No fog of war — the radar shows all uncollected
  flags and all pursuers. Hiding them would make the panel decorative, and the
  panel is the main reason the scrolling maze is playable.
