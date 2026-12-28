# Gopher Wood — Design

Gopher Wood is a Bible-themed chopping game (Genesis 6:14). The code keeps the
genre's internal names: `player` (drawn by `drawLumberjack`) is Noah, chopping
cypress wood for the ark.

## Concept

You chop the bottom of a tall tree trunk from the left or the right. Each chop
drops the trunk down one segment and grows a fresh segment at the top. Branches
stick out of the trunk on the left or the right — if a branch comes down to your
side while you're standing there, it knocks you out. A timer bar is constantly
draining, so you can't stop chopping: every chop tops it back up a little.

The run is no longer one endless score chase. It is **twelve named stages**
drawn from the ark instructions in Genesis 6–7, and each stage asks for a number
of **planks** — one plank per chop landed. Clear the quota and the stage is held
while you catch your breath; carry on and the next stage grows branches thicker
and drains the timer faster. Clear all twelve and the ark is finished.

## The twelve stages

Each entry of `LEVELS` carries a `name`, a `ref` (its verse), a one-line `note`,
and the three numbers that make the stage what it is.

| # | Stage | Reference | Planks | Branch chance | Drain / s |
|---|---|---|---|---|---|
| 1 | Gopher Wood | Genesis 6:14 | 10 | 0.35 | 0.24 |
| 2 | Rooms in the Ark | Genesis 6:14 | 12 | 0.38 | 0.26 |
| 3 | Pitch Within and Without | Genesis 6:14 | 14 | 0.42 | 0.28 |
| 4 | Three Hundred Cubits | Genesis 6:15 | 16 | 0.45 | 0.30 |
| 5 | Fifty Cubits Broad | Genesis 6:15 | 18 | 0.48 | 0.32 |
| 6 | A Window Above | Genesis 6:16 | 20 | 0.51 | 0.34 |
| 7 | The Door in the Side | Genesis 6:16 | 22 | 0.54 | 0.36 |
| 8 | Lower, Second and Third | Genesis 6:16 | 24 | 0.57 | 0.38 |
| 9 | Two of Every Sort | Genesis 6:19 | 26 | 0.60 | 0.40 |
| 10 | Food for the Voyage | Genesis 6:21 | 28 | 0.63 | 0.42 |
| 11 | Thus Did Noah | Genesis 6:22 | 30 | 0.66 | 0.44 |
| 12 | The Lord Shut Him In | Genesis 7:16 | 32 | 0.68 | 0.46 |

The whole ark is 252 planks.

### Why those numbers are fair

A chop adds `CHOP_GAIN` (0.16) to the timer; a stage takes `drain` off it every
second. So a stage demands `drain / CHOP_GAIN` chops a second to stay alive:
1.5 a second on stage 1, rising to 2.9 on stage 12. Three a second is about the
limit with two thumbs, so no stage asks for more than a person can give — a test
in the suite holds that line, and a play-through at a steady rate confirms it
(stage 1 clears comfortably at 2 chops a second; stage 12 runs the timer out at
2.2 and clears at 3.2).

## Mechanics

- The trunk is a vertical stack of `VISIBLE` **segments**, index `0` at the
  bottom (Noah's level) up to the top.
- Each segment carries a **branch** on the `'left'`, on the `'right'`, or
  `'none'`. `randomSegment()` reads the current stage's `branchChance`, so the
  trunk gets busier as the ark goes up. A single segment only ever has a branch
  on one side, so the opposite side is always safe — the game never deals an
  unwinnable board.
- A **chop** takes a side (`'left'` / `'right'`):
  - Noah moves to that side.
  - The segment one above the bottom is about to fall to his level. **If its
    branch is on the side he chose, he is hit and the game ends.**
  - Otherwise the bottom segment is removed, the trunk shifts down, a new random
    segment is appended at the top, **score** and **planks** both go up by one,
    and the timer is topped up by `CHOP_GAIN`.
  - Landing the stage's last plank calls `completeLevel()`.
- The **timer** (`0`..`1`) drains at the stage's rate while `state` is
  `'running'`, and at no other time — a held stage or a finished ark freezes it.
  If it hits `0`, the game ends.
- A lost stage ends the run. Playing again starts over at stage 1; the ark is
  built in one sitting or not at all.
- **Score** is every plank cut this run, and carries across stages. The **best**
  score is stored in `localStorage` under `lumberjack-best` (reads and writes are
  wrapped in `try`/`catch`, so private browsing cannot throw the game over).

## Controls

| Action | Input |
|---|---|
| Chop left | `←` / `A`, or tap/click the left half of the canvas |
| Chop right | `→` / `D`, or tap/click the right half of the canvas |
| Start | any chop input, `Space`/`Enter`, or the Start button |
| Carry on to the next stage | the same inputs on a cleared stage |
| Play again | the same inputs after a game over or a finished ark |

The first input from the title (or a game-over, or a cleared stage) **moves the
run along**; it does not also chop. Once running, left/right inputs chop.

On a phone the shared `../shared/touch-controls.js` layer puts a **◀ Chop** and a
**Chop ▶** button at the foot of the screen, which send the same arrow keys the
game already listens for. Tapping a half of the trunk works too: the canvas
`pointerdown` handler measures the half against the *rendered* box
(`getBoundingClientRect()`), not the backing store, so it is right whatever size
the canvas has been scaled to.

## Fitting the screen

The canvas backing store is a fixed **400 × 600**, so every coordinate in
`game.js` is in canvas pixels and never has to change. The stylesheet does the
fitting:

```css
:root            { --chrome: 220px; }   /* room for the title, read-outs and hints */
html.tc-touch    { --chrome: 285px; }   /* a phone also reserves the chop buttons */

#canvas {
    width: auto;
    aspect-ratio: 2 / 3;
    height: min(600px, calc(100vh - var(--chrome)), calc((100vw - 28px) * 1.5));
}
```

The three terms are, in order: never bigger than life size, never taller than
the space left under the read-outs, and never wider than the page. The touch
layer adds `.tc-touch` to `<html>` and reserves the foot of the screen for its
buttons, which is why a phone hands back more. `body` has no `min-height: 100vh`
— that padding reserve is what used to push the page into a scroll on an iPhone.
Everything else (the title, the read-outs, the overlay text) is sized with
`clamp()`, and a `max-height: 560px` media query drops the stage note and the
verse so a laptop in a short window still gets a trunk worth looking at.

## State model

Globals are exposed for testability, mirroring the other games in this repo:

- `state` — `'idle'`, `'running'`, `'cleared'`, `'over'` or `'won'`.
- `LEVELS` — the twelve stages; `level` is 1-based, so `LEVELS[level - 1]` (and
  the `stage()` helper) is the current one.
- `planks` — planks landed on the current stage; `score` — planks landed this run.
- `trunk` — array of `{ branch }` segments, index `0` at the bottom.
- `player` — `{ side }`, the side Noah currently stands on.
- `timer` — remaining time fraction, `0`..`1`; `best` mirrors `localStorage`.
- Key functions: `startGame()`, `loadLevel(n)`, `nextLevel()`, `chop(side)`,
  `completeLevel()`, `winGame()`, `endGame()`, `showStage()`.

## Rendering

`draw()` paints, back to front: the sky-and-ground background, the trunk
segments with their branches and leaves, the flying chunks of a chopped log,
Noah with his axe (raised, or striking while `chopFlash` lasts), and — only
while running — `drawBars()`: the green draining timer, the amber stage-progress
bar under it, and the `Stage n/12 — Name` label, so a screenshot of the canvas
alone still says where you are.

## Tests

`tests/gopher-wood.spec.js` runs in the `chromium` project (keyboard and mouse)
and covers the original chopping rules plus the stage table, the stage read-out,
clearing a stage, finishing the ark, losing a stage, branch generation, and the
layout at three window sizes. `tests/gopher-wood.touch.spec.js` runs in the
`iphone` project — an iPhone 13 with a touch screen and no keyboard — and checks
that the trunk and the read-outs fit without scrolling, that the chop buttons
clear the trunk, and that a whole stage can be cleared and carried on by touch.

## Assumptions

Decisions taken without asking, noted here as the house rules require:

- **A lost stage ends the run.** There are no lives and no stage select: a hit
  branch or an empty timer sends you back to stage 1. It is the simpler reading,
  it keeps `best` meaningful as a single number, and a full ark is 252 planks —
  long enough to be an achievement, short enough to retry.
- **Score is planks, with no bonus for clearing a stage.** One chop, one point,
  all the way through, so the number on the screen always means the same thing.
- **The `lumberjack-best` localStorage key is unchanged.** It is the key the game
  shipped with; renaming it would only throw away players' existing best scores.
- **Twelve stages**, to match the other polished games in this collection
  (Fishers of Men's twelve mornings, Jordan Crossing's twelve crossings), and
  because Genesis 6 gives comfortably that many distinct instructions.
- **Difficulty rises on a straight line** (planks +2, branch chance +0.03, drain
  +0.02 a stage) rather than by some curve tuned per stage. It is predictable to
  read, easy to retune, and it lands stage 12 just under the three-chops-a-second
  ceiling.
