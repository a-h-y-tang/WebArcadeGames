# Folds of Gilead — Design

## Concept

A game about taking space away from things that will not keep still. Sheep walk
about a pasture; the only thing the player can do is set hurdles. A hurdle is a
bet: it is safe once it stands and costs a life if a sheep touches it before.

It began as Split Ball, with balls in a bare arena. The rules are the same. The
story is Numbers 32, where Gad and Reuben ask for the pastures of Gilead and
promise folds for their flocks, towns for their children, and help for their
brothers across the Jordan. The ending notes that they kept their word (Joshua 22:3).

## Files

| File | Contents |
|---|---|
| `rules.js` | towns, sheep, hurdles, closing land off, points. Never touches the page |
| `scores.js` | everything in `localStorage`, checked as it is read |
| `game.js` | the journey, panels, controls, fitting the screen and drawing |
| `tests/` | `rules.spec.js`, `game.spec.js` and a phone suite |

## Mechanics

The field is 30 × 20 cells with a ring of stone. `grid` says whether a cell is
open, solid or part of the hurdle going up; `kind` says what to draw there.
Percentages count only cells that were open when the town began, so rocks, pools
and vineyards are never part of the goal.

`stepField` always advances 1/120 s, whatever the screen's refresh rate:

1. Move each sheep, one axis at a time. A move into something solid is not made
   and the sheep turns instead, so it can never be inside a wall.
2. Grow the hurdle, 16 cells a second at each end.
3. If any sheep touches the hurdle, it falls. This comes after the growth, so
   growing into a sheep counts too.
4. If both ends are blocked, it stands. A flood fill from every sheep finds the
   grass they can reach, and the rest is closed.

`tick(seconds)` feeds it whole steps and keeps the remainder. The tests set
`autoStep = false` and call `tick` themselves.

## States

`home → playing ⇄ paused`, `playing → cleared → playing`, and `over` or `won`.
There is one panel; `showPanel` says what is in it and hides the rest. Keys do
nothing to a panel for its first 0.4 s, so a press meant for a hurdle cannot
skip it.

## High scores and saves

| Key | Holds |
|---|---|
| `foldsofgilead-scores` | the best five: name, score, town reached |
| `foldsofgilead-run` | the journey, as it stood at the start of its town |
| `foldsofgilead-progress` | the furthest town reached |
| `foldsofgilead-name` | the last name signed |

A lost life is saved at once, so reloading does not bring it back. A finished
journey with a score for the list is held until it is signed; leaving the panel
another way signs it with whatever is in the box, or "Shepherd".

## Any screen

`fitBoard` takes the largest cell that fits. On an upright screen it swaps rows
and columns when drawing, so the long side of the pasture runs down the phone. The
field itself never changes, so turning the phone mid-game is safe. `view` does the
swap for drawing, and the pointer and arrow keys undo it. Land is drawn once to a
hidden canvas and again only when it changes.

## Difficulty

`rules.spec.js` finishes every town with a player that looks one hurdle ahead.
The order of the towns was checked with a second simulated player that acts late
and misses by a cell. It is a guide, not a substitute for people playing.

## Bugs fixed

- The percentage was rounded, so it could show 75% with the town not finished.
- A finished hurdle could still be knocked down for another 1/16 s.
- Setting a hurdle on top of a sheep cost a life at once. It is now refused.
- The game did not start with browser storage blocked.
- Holding Space set hurdle after hurdle.
- The game ran on when its window lost focus.
- Ctrl+P paused and Ctrl+X turned the hurdle.
- Space pressed as a level ended skipped the panel.
- On phones the board was blurred, and its cells a quarter smaller than they are now.
- Two balls could start in the same place.

## Assumptions

1. The folder stays `SplitBall`, so saved links keep working.
2. Two towns in the passage, Nebo and Baal-meon, are left out: it says "their
   names being changed", and twelve is the number used across this collection.
3. The passage does not describe the pastures. Rocks, pools and vines are there
   for play, with a nod to the pools of Heshbon (Song of Songs 7:4) and the vine of
   Sibmah (Isaiah 16:8).
4. One hurdle at a time, and sheep walk only on diagonals, as before.
5. A best score from Split Ball joins the list as "Shepherd", with no town.
6. Leaving in the middle of a town gives up that town's points, and its daylight
   starts again.
