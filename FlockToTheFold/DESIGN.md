# Flock to the Fold — Design

Flock to the Fold is a Bible-themed reskin (John 10, the good shepherd). The code
keeps the genre's internal names: `critters` are the sheep, the `hatch` is the
gate they come through and the `exit` is the sheepfold.

## Concept

A crowd-rescue puzzle. A hatch drops a steady stream of mindless critters into a
cave. They walk forward, turn at walls, fall off ledges and drown in water
without ever thinking for themselves. The player never controls a critter
directly — instead the player spends a small, fixed inventory of **abilities**,
clicking an individual critter to turn it into a tool for the rest of the crowd:
a wall, a shovel, a drill, a staircase, a parachute.

Each level asks for a quota: save *N* of *M* critters before the clock runs out.
There are twelve hillsides, then a win screen. The puzzle is deciding *which*
critter to convert and *when*: a job spent on the wrong critter is gone for good.

This is the repo's first game where the player edits the *world and the agents*
rather than piloting an avatar, which is why it was picked: nothing else in the
collection has an autonomous-crowd mechanic.

## Mechanics

### Grid world

The level is a cell grid, `COLS × ROWS = 80 × 60`, `CELL = 8` world units to a
cell, so 640×480 units in all. Every cell is one of:

| Value | Name    | Solid? | Diggable? | Notes                                |
|-------|---------|--------|-----------|--------------------------------------|
| `0`   | `EMPTY` | no     | —         | open air                             |
| `1`   | `DIRT`  | yes    | yes       | the ordinary terrain                 |
| `2`   | `STEEL` | yes    | **no**    | stops diggers and bashers dead       |
| `3`   | `WATER` | no     | no        | critters fall in and drown           |
| `4`   | `BRICK` | yes    | yes       | laid down by a builder               |

`isSolid()` treats out-of-bounds columns as solid, so critters turn around at
the level edges instead of walking into nothing. A critter that falls below the
last row is lost.

### Critters

A critter is one cell wide and two cells tall. `(x, y)` is its **foot** cell; it
also occupies `(x, y - 1)`, and it stands on `(x, y + 1)`. It carries a facing
`dir` of `+1`/`-1`, an `ability`, a `fallDist` counter and a `bricks` budget.

The simulation is a fixed-step integer state machine — `simStep()` advances the
whole world exactly one tick, and the render loop calls it 10 times a second (30
on Fast). Sheep are drawn part-way between their last two cells, so the slow tick
still looks smooth.
Nothing in the simulation reads the clock or a float delta, so a test can call
`simStep()` by hand and get the same answer every time.

Each tick, for every live, unsaved critter:

1. **Falling**: if the cell below is not solid the critter drops — `2` cells per
   tick normally, `1` for a floater — and accumulates `fallDist`. On landing, a
   fall longer than `SPLAT_DIST = 16` cells kills it, unless it is a floater,
   which survives any drop. A digger or basher that drops into open air has
   finished its job and lands as a walker, rather than boring on through
   whatever it hits next. Gravity applies to blockers too: one assigned in
   mid-air falls to the ground before it takes root.
2. **Blockers**, once landed, do nothing at all — they are scenery with a
   heartbeat.
3. **Working** (standing on solid ground), by ability:
   - **digger** — clears the three cells below it (`x-1 … x+1`) and sinks one
     cell. Steel below it cannot be removed, so the digger reverts to a walker.
   - **basher** — walks up to `BASH_REACH = 12` cells looking for a wall, then
     clears a four-cell-tall swath in the cell ahead and steps into it. Once
     through, or at steel, or having found nothing, it reverts to a walker.
   - **builder** — lays a `BRICK` in the cell ahead and steps up onto it,
     spending one of `BUILDER_BRICKS = 12`. A ceiling in the way turns it
     around; running out of bricks reverts it to a walker.
   - **walker / floater** — moves one cell forward. A blocker (or another
     critter's blocker body) in the way, up to two cells higher or lower,
     reverses it. A ledge one or two cells
     high is climbed; anything taller, or a blocked body cell, reverses it.
4. **Hazards and goal**: entering a `WATER` cell drowns it; reaching the 2×2
   exit footprint saves it and bumps the level's `saved` tally.

### Level flow

A level carries terrain, a hatch, an exit, `total` critters, a `required`
quota, a per-ability inventory and a tick budget. The hatch releases one critter
every `SPAWN_INTERVAL = 20` ticks (every two seconds). The level resolves when
the clock expires, or when every critter has been released and only settled
blockers are left: quota met → next level (or the win screen after level 12),
quota missed → level failed, and `R`, Space or the button retries it with the
run's score put back to what it was (`scoreAtStart`).

`score` counts critters saved across the run; the best run is kept in
`localStorage` under `burrowbrigade-best`. The most sheep brought home on each
hillside, wins only, is kept under `flocktothefold-progress`; a hillside is open
once the one before it has been won. Unreadable or out-of-range saved values are
dropped.

### The twelve hillsides

One is a demonstration, two to six teach one job each, and seven to twelve
combine them (see the table in the README). Seven and eight are the old second
and third levels, terrain unchanged. Each has a scripture reference, a one-line
`tip`, and sometimes `posts`: painted signposts marking a good spot for a job.
The job a hillside stocks most is selected when it begins.

`tests/solutions.js` holds a walkthrough for all twelve. The suite plays each
one as written and again with every job a cell early and a cell late, and checks
that hillsides two to twelve are lost if nobody helps.

### Still and Fast

**Still** stops the simulation without leaving the `running` state or covering
the board, so jobs can be given at leisure. It is what makes a game of moving,
sheep-sized targets fair on a phone. **Fast** runs three ticks where one would
run. Both reset when a hillside begins.

### Abilities

Inventory is per level and strictly finite:

| Key | Ability | Effect |
|-----|---------|--------|
| `1` | Blocker | Freezes the critter into a wall that turns the others back |
| `2` | Digger  | Tunnels straight down |
| `3` | Basher  | Tunnels straight ahead |
| `4` | Builder | Lays up to 12 bricks as a diagonal staircase |
| `5` | Floater | Falls slowly and survives any drop |

An ability can only be given to a live, unsaved, non-blocker critter, and only
while stock remains. Blockers are permanent — there is no "un-block".

## Controls

| Input | Phone | Action |
|-------|-------|--------|
| `Space` | Still | Start / continue; while playing, hold still or go on |
| Click a sheep | Tap | Assign the selected ability |
| `1` – `5`, or an ability button | Button | Select the ability to assign |
| `F` | Fast | Triple speed on / off |
| `P` | ❚❚ | Pause / resume (the card includes the hillside picker) |
| `R` | ↻ | Restart, or retry after a loss |

`pickCritter()` takes the nearest sheep that could accept a job, within 14 px of
a mouse pointer or 28 px of a fingertip. Hiding the tab pauses the game.

## Fitting any screen

`fitBoard()` measures the window, subtracts what stands around the board, and
gives the canvas the largest size left, in whole device pixels per cell so the
terrain has no seams. Upright, the panels stack; when the window is at least 5:4
they stand either side of the board. The shared touch layer runs with
`fit: false`, so it never zooms the page out; `fitBoard()` reserves room for its
buttons, which `style.css` stands on end at the right when the phone is sideways.
It is re-checked a few times a second, since rewrapped text and sliding address
bars fire no resize event.

## Bugs found and fixed

1. **`R` did nothing after a loss**, though the card said it would retry. Space
   threw the player back to level one. Both now retry the same hillside.
2. **The button on the pause card was dead**: it read "Start Game" and did
   nothing. It now says and does what comes next in every state.
3. **One blocker made every level run out its whole clock**, because a blocker
   counts as alive. Settled blockers no longer hold a level open.
4. **Giving a sheep the job it already had wasted a charge**, easily done with a
   double tap.
5. **Diggers and bashers chosen in mid-air lost the job on landing.** They now
   start it when they land.
6. **A basher had to be chosen on the one tick it touched the wall**, or the
   charge was lost. It now walks on to find one.
7. **Walkers strolled through a blocker standing on a two-cell step.**
8. **A blocker could steal the click** meant for a sheep beside it, and the
   target on a phone was about 13 px wide.
9. **The canvas border shifted every click by two pixels.** The border is now on
   the wrapper.
10. **The HUD was rewritten every frame**, waking the touch layer's text watcher
    sixty times a second. It is written only on change.
11. **Clocks ran while paused**, so the level banner vanished behind the card.
12. **The board was a fixed 640×480**, taller than a laptop window with its
    panels and zoomed out on a phone.

## Assumptions

Decisions made without being able to ask; the simpler reading was taken each
time, as instructed.

- **Branch naming.** The scheduled prompt asks for a branch named after the game,
  so this pass is on `flock-to-the-fold`, as earlier polish passes were.
- **Half the old pace.** Sheep crossed 20 cells a second, too quick to tap. The
  tick rate is halved and the level clocks doubled, so the puzzles are unchanged.
- **Blockers do not come home**, as in the genre; quotas allow for them.
- **"Best" is still the best run.** Starting from a later hillside starts a new
  run at zero; the per-hillside tallies are the record for those.
- **Ability names stay plain.** "Digger" says what it does; the theme is in the
  hillsides, not in renamed controls.
- **"DESIGN.md in the game's folder."** The repo's own README asks for a
  lowercase `design.md`; every existing game actually ships `DESIGN.md`, and the
  prompt says `DESIGN.md`, so `DESIGN.md` it is.
- **Not a Lemmings clone.** The mechanic is the inspiration, not the content —
  no original levels, art, names or sprites are reproduced. Levels, ability set
  and tuning are all original and deliberately coarser (cell-grid terrain rather
  than per-pixel), which keeps the simulation integer-exact and testable.
- **Chunky terrain.** Terrain is destroyed a cell at a time rather than a pixel
  at a time. It costs some visual finesse and buys a simulation with no floating
  point in it, which is what makes the Playwright suite deterministic.
- **Fall speed stands in for fall animation.** Rather than animate a fall, a
  falling critter moves two cells a tick and a floater one. "Floats slowly" is
  therefore literally true, and the splat threshold is a plain cell count.
- **Twelve levels**, to match the other polished games in the collection.
- **An ability spent badly is spent.** A basher that finds no wall reverts
  to a walker and the charge is gone. That is the genre's bargain, so levels carry
  a spare of anything a mistimed click can waste rather than becoming
  unwinnable on one bad click.
- **No nuke button.** Classic crowd games offer "destroy everyone" as an escape
  hatch from an unsolvable board; `R` to restart the level covers the same need
  with less state to reason about.
- **Score is lives saved.** No multipliers or time bonus — the HUD already shows
  the quota, so a second number measured in points would be noise.
