# Dino Run — Design

## Game concept

A side-scrolling runner in the spirit of the browser's offline dinosaur game. A
dinosaur runs by itself; the player jumps or ducks what comes from the right. The
road leads through twelve landscapes taken, in verse order, from Psalm 104, the
great psalm of creation.

## Mechanics

- **Running.** The dino stays at `DINO_X`; the world scrolls left at `speed`.
- **Jumping.** One upward impulse, constant gravity, no double jump. A jump
  pressed up to `JUMP_BUFFER` (0.12 s) before landing fires on landing.
- **Ducking.** Shrinks the hitbox, and in mid-air doubles gravity (fast-fall).
- **Lives.** Three. A hit removes the obstacle, costs a life and gives
  `HURT_TIME` (1.5 s) of safety. Clearing a stage restores one life.
- **Score.** `floor(distance / 10)`, counted from the start of the run.

### Stages

`STAGES` holds one row per stage: name, reference, opening speed, length, the
kinds of obstacle that appear, how loose the spacing is, and the colours and
scenery. To add or tune a stage, edit the table.

| # | Stage | Psalm 104 | Speed | New here |
|---|---|---|---|---|
| 1 | First Light | v. 2 | 340 | cactus |
| 2 | Cloud Country | v. 3 | 365 | rock |
| 3 | Rising Hills | v. 8 | 390 | thicket |
| 4 | Valley Springs | v. 10 | 415 | stream |
| 5 | Singing Branches | v. 12 | 440 | bird |
| 6 | Green Pastures | v. 14 | 465 | |
| 7 | Cedars of Lebanon | v. 16 | 490 | stump |
| 8 | Wild Goat Crags | v. 18 | 515 | |
| 9 | Moonrise | v. 19 | 540 | flock |
| 10 | Forest by Night | v. 20 | 565 | |
| 11 | Sunrise | v. 22 | 590 | |
| 12 | The Great Wide Sea | v. 25 | 615 | |

Speed rises by `STAGE_RAMP` within a stage, so each one hands over at the next
one's pace. After stage 12 the state is `won`; *Keep Running* starts another lap,
`LAP_SPEED` faster each time, up to `MAX_SPEED`.

### Fair spacing

Gaps are measured in **time**: the length of the obstacle, plus a whole jump
(`AIRTIME`, 0.63 s), plus `REACT_TIME` (0.35 s) on the ground, plus random slack.
Every ground obstacle can be jumped and every bird can be jumped or ducked, so
any run can be survived. The tests prove it with a simple scripted runner that
clears every stage untouched on laps 1, 2 and 5, with several random seeds.

### States

`idle` → `running` ⇄ `paused`, then `over` (no lives left) or `won` (stage 12
cleared). `proceed()` is the one place that decides what the big button, Space and
a tap do in each of them.

## Controls

| Key | Touch | Action |
|---|---|---|
| Space / ↑ / W / click | tap the picture, Jump | Jump; start, resume, run again |
| ↓ / S | hold Duck | Duck |
| P | ❚❚ | Pause / resume |

## Fitting any screen

`fitView()` sizes the game to the window and draws at the screen's own pixel
density. The view is always **600 world units wide**, so every screen gives the
same warning of what is coming. Spare height becomes sky (220 to 540 units). The
heading, help and touch buttons are measured, so nothing needs scrolling upright
or sideways. `touch-controls.js` runs with `fit: false`, because its own fitting
works by zooming the page out.

## Bugs found and fixed

1. **Impossible gaps.** The minimum gap was a fixed 300 units, but at top speed a
   jump covers about 456, so the next obstacle could already be under the
   landing. Gaps are now measured in time.
2. **The sky emptied.** Clouds were removed at the left edge and never replaced.
3. **Skipped result.** Holding Space through a fall, or pressing it a moment too
   late, restarted at once and hid the score. Key repeats are ignored, and a
   result stays up for at least half a second.
4. **Duck keys.** Letting go of one duck key stood the dino up while the other was
   still held; a duck pressed during a pause was lost; and losing the window
   mid-duck left it stuck down.
5. **Hidden tab.** Switching away did not pause the run.
6. **Blocked storage.** The game did not start when the browser blocks storage.
7. **Phones.** The fixed 600 px page was zoomed out to fit, leaving small text.

## Testing approach (TDD)

State and logic are plain globals in a classic script, and physics advances
through `step(dt)`, so tests drive the real simulation without waiting for frames.
The tests in `tests/` were written before the code: `dino.spec.js` for desktop,
`dino-run.touch.spec.js` for an emulated iPhone using touch only.

Two older tests changed with the design: the fixed 600×200 canvas test now checks
the 600-unit view, and "a cactus ends the game" starts from the last life.

## Assumptions

- **Theme.** `CLAUDE.md` prefers a Christian theme. Psalm 104 suits a run through
  landscapes and leaves the rules and the name as they were. Quotations are from
  the King James Version.
- **Three lives** instead of one, so that a first-time player on a phone can get
  past the opening stages.
- **Laps** keep the endless run for players who want one, and keep the best score
  meaningful once all twelve stages are cleared.
- **A run started from a later stage scores from 0**, so skipping ahead gives no
  free points.
- **Difficulty** was tuned with the scripted runner, not with people.
- **No sound**, as before.
- **Storage keys.** `dino-best` is unchanged, so existing best scores survive;
  `dino-stage` is new and holds the furthest stage's index, from 0.
- **Branch.** `dino-run` was already taken by the pull request that added the
  game, so this work is on `dino-run-polish`.
