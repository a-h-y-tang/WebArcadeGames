# Count the Cost: design

## Concept

One decision, over and over: *when to drop*. A block slides between two walls
above a tower; dropping it keeps only what rests on the course below. The game
was called Stacker, which is a trademarked arcade title. Its new name comes from
Luke 14:28, about a builder who should ask whether he can finish his tower. The
rules, the controls and the twelve storeys' lengths and speeds are unchanged.

## Files

| File | Holds |
|---|---|
| `storeys.js` | The twelve storeys: name, courses, speed, verse |
| `game.js` | The rules. `newRun`, `slide` and `drop` work on a plain `run` object and touch neither the page nor the clock |
| `scores.js` | Everything in `localStorage`, checked on the way back in |
| `draw.js` | The picture. Reads a run, never changes one |
| `ui.js` | Header, cards, input and the frame loop |

`drop(run, frame)` returns what happened (`kind`, `points`, the pieces `cut`,
`storeyDone`, `end`), and the interface shows it. The rules never call the
interface, so the tests can play whole games without drawing one.

## Mechanics

- **World.** 480 units wide; a course is 40 high; the first block is 200 wide,
  and none may be wider.
- **Speed.** Set by the storey (110 to 340 units a second), plus 10 for each
  course laid in it.
- **True drops.** Within 4 units, or half a frame of travel if that is more: a
  block is only ever seen where a frame leaves it, and must not be able to step
  over the window. Frames slower than 1/30 s do not widen it further. A true drop
  adds 8 units of width.
- **Storeys.** 69 courses over twelve storeys. Finishing one adds 24 units of
  width.
- **Lives.** Three. A drop with no overlap costs one and leaves the tower alone.
- **Points.** See the README. The score used to be a count of blocks, so it
  could never pass 69 and rewarded a scrape as well as a perfect drop.

## Screens

`menu`, `scores`, `playing`, `paused`, `over` and `won`. Every screen but
`playing` is the same card with different words, and the game behind it is
`inert`. After play ends by itself, presses are ignored for half a second,
because a player hammering Space has not yet seen the card.

## High scores

The top five `{ name, score, storey }` live under `countthecost-scores`. When a
run ends its score is stored **at once**, under the last name used; signing it
only changes the name. Closing the tab while the name box is open therefore
loses nothing. Among equal scores the older stays ahead.

The run in progress is saved after every drop (`countthecost-save`) and offered
as **Continue**. Starting a new tower instead puts the old one's score on the
list, if it earns a place. A saved run that breaks the rules is ignored.

## Any screen

`fitCanvas()` matches the canvas to its box each frame and works out one scale:
the 480 units between the walls always fit across, and at least 400 fit down.
Wide windows show more country, tall ones more tower. On a phone a tap anywhere
on the board drops the block, so no on-screen buttons take up room.

## Bugs fixed in this pass

1. Holding Space down dropped a block on every key repeat and burned all three
   lives in a moment.
2. A right click dropped a block.
3. Switching tab or window did not pause.
4. Closing or refreshing the page lost the run and its score.
5. On a screen slower than 60 frames a second (a phone saving power) the fastest
   blocks could step over the window for a perfect drop.
6. The canvas ignored the screen's pixel ratio, so it was blurred on phones, and
   in landscape the tower was a thin strip.
7. A player still tapping when the last life went could restart before seeing the
   score.

## Tests

`rules.spec.js` covers the rules and storage, including a player who finishes
the tower at 60 frames a second; `count-the-cost.spec.js` plays by keyboard and
mouse; `count-the-cost.touch.spec.js` plays on a phone by touch alone. `autoSlide`
in `ui.js` lets them stop the block and place it exactly.

## Assumptions

- The folder and catalogue id stay `Stacker` and `stacker`, so links keep working.
- The tower is one climb, so "more levels" means its twelve storeys, now open to
  start from once reached. Such a run starts at 0 points, so it cannot beat a
  full climb of the same quality.
- An old best (`stacker-best`, in blocks) counts as ten points a block, the least
  those blocks would earn now. It shows as Best but has no name, so it is not in
  the top five.
- Verses are quoted from the King James Version, some shortened at the start.
- Ark Builder also stacks, but endlessly and without storeys or lives; the two
  stay separate games.
