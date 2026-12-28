# Manna Catch — Design

A Bible-themed catching game (Exodus 16) in the style of early-1980s console
classics. The code keeps the genre's internal names: `bomber` is the cloud,
`bombs` are manna flakes, `buckets` are baskets, `wave` is the morning, and an
"explosion" is manna melting.

## Concept

A cloud drifts across the top of the screen raining manna. The player slides a
stack of baskets along the bottom and must gather every flake before it reaches
the sand. The game is twelve mornings long: two weeks of six gathering days, each
closing with the Sabbath, when no manna fell.

## Mechanics

- **World.** All logic is in a fixed 600×400 world, whatever the size on screen.
- **Cloud.** Moves at `today().cloud`, bounces off the walls, and lets a flake go
  every `today().every` seconds. On a `turns` morning it also turns back in
  mid-sky, at uneven times from `nextTurn()`, which are the same on every play.
- **Flakes.** Fall at `today().fall`. `flakeXAt(b, age)` gives the sideways place
  from the morning's `wind` and `sway`, kept inside the walls.
- **Catching.** A flake is caught while it is inside the top basket (`CATCH_Y` to
  `CATCH_Y + RIM`) and within reach. It scores the number of the morning.
- **Missing.** A flake that reaches `FLOOR_Y` costs a basket, melts the rest, and
  empties the omer being filled. An omer already full is kept.
- **Finishing a morning.** Gather `today().need` flakes. The air is cleared, a
  basket is added (all five after the sixth morning), and a card waits for the player.
- **States.** `idle → running ⇄ paused`, `running → cleared → running`,
  `running → over | won → running`. `goOn()` is the one action behind both Space
  and the big button.
- **Levels.** `DAYS` holds the twelve mornings. Each is quicker than the last.
  Names and verses are listed in the README.
- **Saving.** `localStorage`: `kaboom-best` (best score; the old key, so nobody
  loses theirs) and `manna-catch-day` (furthest morning reached).

## Controls

See the table in the README. One `pointermove` handler on the window serves both
mouse and finger, so a thumb can steer from below the board without covering the
baskets. A held key wins over the pointer. The touch buttons come from
`shared/touch-controls.js`.

## Fitting the screen

`fitBoard()` gives the board the largest 3:2 rectangle the window has room for,
clear of the touch buttons: they sit below it upright and beside it sideways. The
canvas is backed with real device pixels, and `draw()` maps the world on to it
with one transform. The shared script's own page zoom is turned off (`fit: false`).

## Bugs fixed in the polish

Each has a test under `regressions` or `twelve mornings`.

1. Flakes still in the air when a day ended carried into the next one and sped up
   as they fell.
2. A flake that visibly dropped into the side of the basket was not caught, because
   only the instant it crossed the rim was checked.
3. The sand was drawn with a height of zero, so the baskets hung in the sky.
4. The mouse still moved the baskets while the game was paused.
5. A quick mouse that left the board stranded the baskets short of the wall.
6. A nudge of the mouse cancelled a held arrow key.
7. The baskets kept running if Caps Lock or Shift changed mid-press, or if the
   window lost focus with a key down; a key held across the start was forgotten.
8. Space mashed as the last basket went skipped the result.
9. Holding P flickered between paused and running, and Space did not resume.
10. Hiding the tab did not pause the game.
11. The game did not load when browser storage was blocked.

## Testing

The game is a single classic script, so its state and functions are plain globals
in the tests. Nothing in the simulation is random, and all motion goes through
`step(dt)` in fixed sub-steps, so tests simulate frames without waiting for them.

One test plays all twelve mornings with a simple player limited to 80% of keyboard
speed, and requires each to be cleared without a miss. That proves the mornings
are fair; it does not measure how hard they feel to a person.

## Assumptions

- **Which game.** No game was marked In Progress, so this one was picked at random
  from those with no polish pull request, open or merged.
- **An ending.** The old game sped up for ever and in time outran the baskets.
  Twelve mornings with an ending replaces that.
- **"Morning", not "Day".** With a Sabbath between the weeks, the seventh morning
  of gathering is not the seventh day.
- **A miss still empties the omer**, as before. Only the double portion is new, and
  there the first full omer is kept so one slip does not cost twenty flakes.
- **Starting later is allowed.** Any morning reached can be chosen. The score
  starts at 0, and later mornings pay more, so one best score is kept for all.
- **Fixed catch line.** The baskets stay at one height however many remain.
