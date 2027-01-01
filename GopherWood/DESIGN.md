# Gopher Wood: design

## Concept

A fast chopping game about Noah cutting timber for the ark (Genesis 6:14). One decision, left or
right, made again and again against fading light. Twelve stages take the ark from the first plank
to the shut door.

## Files

| File | What it does |
|---|---|
| `stages.js` | The twelve stages: names, verses, planks, branches and drain |
| `scores.js` | Everything kept in `localStorage`, checked when read |
| `game.js` | The rules. `game` is the whole state; `chop()` and `tick()` change it |
| `draw.js` | The picture, painted from `game` on a canvas |
| `ui.js` | The clock, the input, the read-outs and the card (menu, stage done, result, scores) |

They are plain scripts that share globals, like the other games here, so the game opens straight
from the disk and the tests can call the rules directly.

## Mechanics

- The trunk is eight pieces, lowest first. Each has a branch on the left, on the right, or none.
  A piece never has two, so one side is always clear. The lowest two of a new trunk have none.
- `chop(side)` moves Noah to that side and drops the trunk by one piece. If the piece that comes
  down beside him has its branch on his side, the game is over. Otherwise it is a plank.
- The light goes from 1 to 0. It loses `drain` a second and wins back `CHOP_GAIN` (0.16) a chop.
- Staying in the light takes `drain / CHOP_GAIN` chops a second: 1.5 at stage 1 and 2.9 at
  stage 12. Three is about the limit for two thumbs, and a test keeps every stage below it.
- The light waits for a second (`GRACE`) at the start of a stage and after a break, or until the
  first chop, so there is time to look at the trunk.
- **Points.** 10 for a plank. A cleared stage adds a point for each tenth of a second it could
  still have lasted: `(1 + (planks − 1) × CHOP_GAIN) / drain`, less the time used. With planks
  alone, everyone who finished the ark would have the same 2,520 points.
- Clearing a stage opens the next one for good. A game may start at any open stage, from no points.

| # | Planks | Branches | Drain a second |
|---|---|---|---|
| 1 | 10 | 0.35 | 0.24 |
| 2 | 12 | 0.38 | 0.26 |
| 3 | 14 | 0.42 | 0.28 |
| 4 | 16 | 0.45 | 0.30 |
| 5 | 18 | 0.48 | 0.32 |
| 6 | 20 | 0.51 | 0.34 |
| 7 | 22 | 0.54 | 0.36 |
| 8 | 24 | 0.57 | 0.38 |
| 9 | 26 | 0.60 | 0.40 |
| 10 | 28 | 0.63 | 0.42 |
| 11 | 30 | 0.66 | 0.44 |
| 12 | 32 | 0.68 | 0.46 |

## Controls

`←` `→` or `A` `D` chop, `Esc` or `P` opens the menu, `Enter` and `Space` press the gold button.
On a touch screen there are two chop buttons, and either half of the picture chops as well. Chops
answer to the finger going down, so two thumbs can drum without waiting for each other.

- **The quiet moment.** A chop meant for the trunk must not press a button on the card that has
  just come up. For 0.6 seconds the card takes no key and no click (`.quiet`).
- A key held down counts once, and keys with Ctrl, Alt or Cmd are left to the browser.
- The game stops and shows the menu when the tab is hidden or the window loses the focus.

## Fitting the screen

The header takes the height it needs and the canvas all the rest. `resize()` in `draw.js` picks
the largest scale at which the whole trunk (548 units high) and both branches (290 wide) fit, and
then widens or raises the world to fill the box: more forest on a wide screen, more leaves on a
tall one. The canvas has as many pixels as the screen, up to three for each CSS pixel.

The chop buttons are below the picture. On a low, wide screen, such as a phone held sideways, they
move to its lower corners, clear of the tree and of Noah.

With `prefers-reduced-motion` the trunk moves at once and the cut pieces do not fly.

## What the browser remembers

| Key | Value |
|---|---|
| `gopherwood-scores` | The top five: `[{ name, score, stage }]` |
| `gopherwood-reached` | How many stages are open |
| `gopherwood-name` | The last name given |
| `lumberjack-best` | Most planks in one game. The first version's record, still kept |

If the browser refuses storage, the values live in memory until the page is closed.

## Bugs found and fixed

- A chop too many as a stage or game ended skipped the result and started the next one.
- Holding a chop key kept chopping by itself.
- `Alt+←`, `Ctrl+A` and `Ctrl+D` were taken from the browser and chopped.
- There was no way to stop. Now there is, and looking away stops the clock.
- The verse on the page was marked as King James but was not its wording.
- The branch that ended the game was never shown coming down beside Noah.
- On a phone held sideways the trunk was very small.
- The axe swing was counted in frames, so it was shorter on faster screens.
- The folder had both `DESIGN.md` and `design.md`, which are one file on Windows and macOS. The two
  were identical; this one is left.
- In the tests, an init script that seeded `localStorage` could run again on a reload and undo
  what the game had saved. The helper now seeds from the page.

## Tests

`rules.spec.js` calls the rules without a clock. `gopher-wood.spec.js` plays with the keyboard and
the mouse at five window sizes. `gopher-wood.touch.spec.js` plays on an iPhone, both ways up.

## Assumptions

- **The name stays.** It is a phrase from Genesis, not a trademark.
- **One life, as before.** A branch or the dark ends the game. Being able to start at any stage
  reached makes up for it.
- **The rules, the stages and their numbers are as they were.** New are the points for light to
  spare, and the second to look at a new trunk.
- **A game is not saved when the page is closed.** The whole ark takes only a few minutes, and a
  saved game could be reloaded to undo a mistake. Stages reached and scores are kept.
- **A top five score is saved even if Save is not pressed**, under the name in the box or "Friend",
  when the player goes on. Closing the page on the result loses it.
- **No sound**, like before.
- The branch is called `gopher-wood-polish` because `gopher-wood` was already taken.
