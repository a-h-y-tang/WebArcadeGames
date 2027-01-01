# Leaped over a Wall: design

"For by thee I have run through a troop; and by my God have I leaped over a wall."
(Psalm 18:29)

## Game concept

A one-button runner. The runner goes forward alone and the player chooses only
**when to press**. A hundred levels walk through Psalm 18 in verse order, each
named with words of the King James text, and ten hidden levels are named from
Habakkuk 3, which ends on the same high places.

The game was called Geo Dash. That name is too close to *Geometry Dash*, a
trademark, so it has a new one. The rules, the modes, the controls, the shop and
the 110 levels are the same. The folder is still `GeoDash`, so links go on working.

## Mechanics

The world is 1280 by 720 whatever the window. The runner is 40 by 40, stays at
`x = 300` between the ceiling (100) and the ground (620), and the course comes
to meet them. Speed, pull and leap rise along a `progress^1.5` curve, from 380
px/s at level 1 to 1130 at level 100.

| Mode | Psalm 18 | A press | Hurt by |
|---|---|---|---|
| **Run** | v. 29 "leaped over a wall" | leaps, from the ground; hold to leap again on landing | thorns, wheels, the side of a wall |
| **Wind** | v. 10 "the wings of the wind" | rises while held | thorns, wheels, the side of a wall |
| **Lightning** | v. 14 "he shot out lightnings" | slants up while held, down when not, always at 45° | anything, the ground too |
| **Hail** | v. 12 "hail stones" | falls the other way, from a surface | thorns, wheels, the side of a wall |
| **Cloud** | v. 12 "his thick clouds passed" | puffs up, in the air too | thorns, wheels, the side of a wall |

A level has 4 sections (level 100 has 8) with a gate between them that changes
the mode. There are also **orbs** (press near one for a leap in the air),
**turning gates** (down becomes up), **pace gates** (×1.5 or ×0.7), a
**checkpoint** at the end of each section, **three coins**, and the **goal**.

### Courses

`buildCourse(level)` lays a course from the level's own seed, so a level is the
same course every time and can be learned. Courses used to be drawn with
`Math.random` on every load. A best percentage then meant little, and about one
course in sixteen (41 of 660 tried) could not be finished with every coin by the
solver described below.

`tests/solver.js` plays courses by searching for presses. It changes its mind no
more often than a person can. `tests/find-seeds.js` uses it to choose, for each
level, the first course that can be finished **with all three coins and from
every checkpoint** at the slowest hands that work: 150 ms between choices for
most of the first seventy, and 67 ms at the least for level 110. The tests prove
this for all 110 levels on every run.

**After any change to `course.js`, `physics.js` or the numbers in `levels.js`,
run `node GeoDash/tests/find-seeds.js` (two minutes) and paste in `SEEDS`.**

Hidden levels used a difficulty of 1.5 where the scale ends at 1. That laid one
obstacle on top of the next, and hidden level 5 could not be finished at all.
They now use 1, and are hard through their speed, pull and order of modes.

### Time

The run moves in ticks of 1/120 s, each in 4 slices, and `draw` places it
between ticks. The game is the same on a 60 Hz and a 144 Hz screen. It used to
move once for each frame, and a press was remembered for 12 *frames*.

### Score

Clearing a level outside practice gives a score.

| | |
|---|---|
| The level | 1,000 for level 1 and 50 more for each after it; 6,000 for a hidden one |
| Each coin | +200 |
| The run that clears it began at the start, not at a checkpoint | +1,000 |
| Each fall since the level was opened | −100, but never more than half of what the level is worth |

The best five are kept with the name and the level, and are opened from the home
screen. A score that makes the five is **stored at once** under the last name
used (or "Friend"). The form only changes the name, so closing the page early
loses nothing.

## Controls

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Press | `Space`, `↑`, or click anywhere off a button | Touch anywhere off a button |
| Pause | `Esc`, `P` or **Pause** | **Pause** |
| Back, in a menu | `Esc` | the button |
| Set or remove a practice mark | `Z` / `X`, or the buttons | the buttons |
| Levels | **☰** | **☰** |

## Code

| File | Role |
|---|---|
| `levels.js` | The 110 levels, the modes and the seeds |
| `course.js` | Lays out a course from a seed |
| `physics.js` | How a run moves: `startRun`, `press`, `tick`. No page, no clock |
| `rewards.js` | The shop and the trophies |
| `scores.js` | Points, the top five, and reading and writing the save |
| `game.js` | What is going on: the level, falls, clears, coins, sound, the loop |
| `draw.js` | The picture |
| `ui.js` | Fitting the window, the figures, the menus and the input |

They are plain scripts that share one scope, so the game opens from the disk.

`game` is what is saved and `state` is the level being played. `state.status` is
`ready` → `running` → `hurt` → `running`, or `running` → `arriving` → `won`. A
clear is paid and scored as it arrives, so leaving during the cheering loses nothing.
`menu` is the open menu, or null. Waiting (after a fall, after the goal) is
counted in game time in `tickGame`, not with `setTimeout`, so it stops with the
pause and cannot reach into another level.

### Fitting the screen

`layoutStage()` gives the picture the largest 16:9 box that fits. From 560 px
across, the figures sit on its corners. Under that, on an upright phone, they use
the space above and below it, and the rest of the screen is a tap zone. A window too low to spare that space keeps the
figures in its corners. Narrower boxes drop buttons that are also on the pause menu. The canvas has as many dots
as the box shows, up to 1920 across.

### What is stored

| Key | Holds |
|---|---|
| `tangStudios_neonDash_v37` | Coins, bests, badges, what was bought, settings. The key and its shape are the old ones, so nobody loses a save |
| `leaped-over-a-wall-scores` | The top five: `{ name, score, level }` |
| `leaped-over-a-wall-name` | The last name signed |

Everything read is checked, and a save made by another window is taken up at once. If the browser refuses to store, the page remembers
until it is closed.

## Bugs fixed

- There was never any sound in Chrome: it was set up before the first press and never woken.
- Courses changed on every load, and some could not be finished.
- A coin past a checkpoint was paid again after every fall.
- The "no checkpoints" badge could not be earned.
- A fall counted down on a timer that went off in the next level opened.
- Opening the trophies during a run lost the run.
- A held key turned the hail over and over; a held finger did not.
- A press in hail just before it landed was lost. It now counts on landing, as in run.
- The gate into lightning hurt anyone who was on the ground.
- Leaving a level threw away the best percentage of that run.
- The "Photon Stream" trail cost 15 coins and drew nothing.
- Sparks from an orb were drawn off the screen.
- The level cards could not be reached from the keyboard.
- The game ran on behind other windows.
- Notes about trophies were hidden behind the menus.

## Testing

`npx playwright test GeoDash/tests/` from the root of the repository.

- `rules.spec.js`: the levels, the solver's proof, and how each mode moves. No page.
- `play.spec.js`: clearing, scores, falls, keys, menus and saves.
- `review.spec.js`: cases found in review.
- `screen.spec.js`: the picture, the figures and the menus at many window sizes.
- `wall.touch.spec.js`: the same by touch on a phone.

`tickGame()` lets a test play a minute of game at once.

## Assumptions

1. **The old name had to go; the game did not.** The brief asks to leave the game
   alone unless the name breaks a trademark. Psalm 18 has running, leaping, wind,
   lightning, hail and clouds, so the theme fits the modes that were there.
2. **Only clearing a level scores.** A score for part of a level would fill the
   five with unfinished runs, and the best percentage already records those.
3. **No levels were added.** There are 110. The work went into making each one
   fair and the same every time.
4. **Hidden levels are easier than they were**, because they could not be finished.
5. **"Tang Studios" and its hidden look stay.** They are the owner's.
6. **Verses** were checked by script against a digital King James text. Lines about
   wrath and war were passed over.
7. **The balance was measured with the solver.** No person has play-tested it.
