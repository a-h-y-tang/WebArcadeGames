# Run the Race — design

*"Therefore let us also lay aside every encumbrance and the sin which so easily
entangles us, and let us run with endurance the race that is set before us."*
— Hebrews 12:1

## Concept

A 400 metre stadium foot race on an HTML5 canvas, seen from the side. The
player runs in the near lane; three rival runners share the track. The race is
not won by mashing the keys as fast as possible: every stride above a steady
cruise burns strength, and a runner who burns it all is *spent* and can only
jog. Hurdles stand in the lane and must be jumped; water cups along the track
give strength back. The winner is the runner who paces the whole distance,
which is the point of the verse the game is named for.

Nothing in the game is random. Rival pace is a fixed function of the distance
they have covered, and hurdles and water cups sit at fixed marks, so a race is
reproducible and the Playwright tests can simulate one frame by frame.

## Mechanics

### Striding

Speed is built by *alternating* two keys, left and right, one per stride:

- An accepted stride adds `STRIDE_IMPULSE` (1.8 m/s) to the speed.
- A stride on the same side as the last accepted one is refused — it gives no
  speed. Rhythm, not mashing, is what moves the runner.
- Speed bleeds away continuously: `speed -= speed * DRAG * dt` with
  `DRAG = 0.9 /s`, so holding 8.8 m/s takes a little over four strides a
  second and an all-out hammering tops out at the cap. Stop striding and the
  runner coasts to a walk.
- Speed is capped at `MAX_SPEED` (11 m/s), or `SPENT_MAX_SPEED` (2.5 m/s) while
  spent. A runner who goes over the cap is pulled back down to it at
  `OVER_CAP_DECEL` (6 m/s²) rather than snapping, so going spent at full speed
  looks and feels like a fade.

### Strength (the endurance budget)

`strength` runs from 100 down to 0.

- Above `CRUISE_SPEED` (7 m/s) it drains at `DRAIN_K * (speed - CRUISE_SPEED)²`
  per second, with `DRAIN_K = 1.0`. The cost is **quadratic**, which is the
  heart of the game: 8 m/s costs 1 a second, 8.8 m/s costs 3.2, and a flat-out
  11 m/s costs 16. Below the cruise speed strength comes back at
  `(CRUISE_SPEED - speed) * RECOVER_RATE`, with `RECOVER_RATE = 1.8`.
- At 0 the runner is **spent**: the speed cap drops to 2.5 m/s until strength
  climbs back to `SPENT_RECOVERY` (80), which only happens by jogging. Going
  spent costs roughly ten seconds, so it is the mistake to avoid.
- Each water cup collected adds `CUP_STRENGTH` (30).

The sums work out like this. The budget is 100 plus 90 from the three cups.
Held at 8.8 m/s the whole way, 400 m takes 45 s and costs about 147 — inside
the budget, and fast enough to win. Flat out at 11 m/s the budget lasts twelve
seconds, after which the runner is spent for ten, and the average over the
rest of the race drops to about 6 m/s. Pacing beats mashing by a clear margin,
and both are tested in `tests/run-the-race.spec.js`.

### Hurdles and jumping

Six hurdles stand at 60, 130, 180, 250, 320 and 370 metres. A jump lasts
`JUMP_TIME` (0.55 s), during which the runner is airborne:

- Crossing a hurdle's mark while airborne clears it.
- Crossing it on the ground is a **stumble**: speed drops to 30 %, and for
  `STUMBLE_TIME` (0.8 s) strides and jumps are refused.
- There is no double jump; a jump cannot be started while airborne or
  stumbling.
- In the air, strides are refused (there is nothing to push against) but drag
  is lighter (`AIR_DRAG = 0.15 /s`), so a well-timed jump costs very little —
  about 8 % of the speed, against the 70 % a clipped hurdle costs.

### Water cups

Cups stand at 100, 200 and 300 metres and are taken simply by running past the
mark — no key press. They give `CUP_STRENGTH` back and raise a banner.

### Rivals

Three rivals run fixed pace plans, accelerating toward their target speed at
`RIVAL_ACCEL` (3 /s):

| Rival | Plan | Target speed | Finishes in |
|---|---|---|---|
| Blue | fast starter who fades | 10.0 m/s to 150 m, then 6.4 m/s | ~54 s |
| Green | even pace all the way | 8.0 m/s | ~50 s |
| Amber | saves it for the finish | 6.8 m/s to 280 m, then 9.5 m/s | ~54 s |

Green is the runner to beat, and beating Green needs an average above 8 m/s —
faster than the free cruise speed. Strength has to be spent, but not all at
once. A rival still running is drawn in its own lane; one too far ahead or
behind to be on screen shows as a chevron with the gap in metres.

### The race

- `startGame()` puts the game in `countdown` for `COUNTDOWN` (2 s). Strides and
  jumps are refused until the gun; the clock does not run either.
- The clock runs in `running`. `P` pauses.
- Distance stops at `RACE_LENGTH` (400 m). Crossing the line finishes the race:
  the place is `1 +` the number of rivals already across, and the time is
  banked as the best in `localStorage` when it beats the stored one.

## Controls

| Action | Keyboard | Phone |
|---|---|---|
| Stride (alternate the two) | **←** / **→**, or **A** / **D** | the two pad buttons |
| Jump a hurdle | **Space** or **↑** | **Jump** |
| Start / restart | **Space** or **Enter**, or the Start button | tap **Start** |
| Pause | **P** | **❚❚** |

Space starts the race from the title and results screens and jumps while
running, so one key covers both without ambiguity.

## Code tour

`game.js` is a single classic (non-module) script, like the other games here,
so the Playwright tests can read and poke state as plain globals. All motion is
per second and advanced by `step(dt)`; `requestAnimationFrame` only supplies
`dt` and calls `draw()`, so the tests can run a whole race deterministically
without touching wall-clock timing.

- **Constants** — track, striding, strength, hurdle and rival numbers.
- **State** — `state`, `dist`, `speed`, `strength`, `spent`, `airborne`,
  `airTime`, `stumble`, `hurdles`, `cups`, `rivals`, `raceTime`, `best`,
  `inputCount` (bumped by every keydown so tests can confirm a refused press
  was actually processed).
- **Rules** — `stride(side)`, `jump()`, `maxSpeed()`, `updateStrength(dt)`,
  `checkHurdles()`, `checkCups()`, `updateRivals(dt)`, `place()`, `finish()`.
  These are pure enough to be driven straight from a test.
- **Rendering** — `drawSky()`, `drawCrowd()`, `drawTrack()`, `drawHurdles()`,
  `drawCups()`, `drawRunner()`, `drawStrengthBar()`, `drawProgress()`,
  `drawBanner()`. The camera keeps the player at a fixed screen x
  (`PLAYER_X`) and the world scrolls past; rivals are drawn in lanes further
  up the screen, offset by the distance between them and the player.
  `drawRunner()` is one function for all four runners: hip and knee angles
  come from a running cycle driven by the distance covered, the arms swing
  against the legs, and a jump swaps in a hurdler's lead-leg pose.

### The test seam

`autoStep` is the one concession to the tests. The render loop advances the
simulation only while it is true; the Playwright specs switch it off and call
`step(dt)` themselves, so a race runs frame by frame and the same race twice
over gives exactly the same numbers. `settleMarkers()` is the other: it marks
the hurdles and cups behind the runner as dealt with, so a spec that places the
runner at the 125 m mark is not judged for the hurdles it never ran past.

## Assumptions

Decisions taken without asking, as the task allows — the simpler reading each
time:

1. **Water cups are automatic.** Making the player press a key to take one
   would compete with the striding rhythm for no real gain, so running past the
   mark is enough.
2. **Only the player's lane has hurdles that matter.** Rivals are animated
   jumping over theirs and never stumble, so the rival pace plans stay
   deterministic and the race stays readable. The player is the one being
   tested.
3. **Crossing the line ends the race** rather than waiting for the whole field
   to finish. A rival still short of the line at that moment is counted as
   beaten, which is what actually happened.
4. **No false starts.** Pressing a stride key during the countdown is simply
   refused, with no penalty. A disqualification would be a harsh end to a
   family game.
5. **Rivals are named by their lane colour** (Blue, Green, Amber) rather than
   given names of biblical figures, so nobody in Scripture is cast as a loser.
6. **Best score is the fastest finishing time**, in any place, stored in
   `localStorage` under `runtherace-best`. Finishing a 400 is worth recording
   even from fourth.
7. **One fixed race.** There are no levels or difficulty settings: the same
   400 m, the same six hurdles, the same three rivals every time, so times are
   comparable and the game can be beaten by running better.
8. **Metres are world units** and `PX_PER_M` is 6, giving a 120 m view of the
   track on a 720 px canvas.
9. **The countdown is two seconds**, not the long set-and-hold of a real start.
   A game that is restarted often should not make the player wait.
