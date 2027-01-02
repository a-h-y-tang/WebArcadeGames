# 8-Ball Pool — Design

## Concept

Eight-ball, against the computer in twelve rooms or against a friend. *8-ball pool* is the
common name of the game, not a trademark, so it stays. Nobody plays for anything but the
fun of it: the rooms are the sort a church keeps a table in.

## Mechanics

The rules are as they were, in `judge()`, with one mended: the 8 going down **on the
break** used to lose the game. It is now put back, as is usual.

### The twelve rooms

`rooms.js` holds each room's rival, verse, pockets, cloth and the skill of the rival.
Two players share the table the game has always had.

### Journey, tries and score

- `gamePoints()` scores a finished game. A loss takes one of three tries.
- The journey ends at the last try, after room twelve, or by choice from the menu.
- Fouls are counted as they happen. The shot that ends a game is not.

## The balls

`World` moves in steps of 1/240 second whatever the frame rate. That makes a shot end the
same every time, which three things rely on: the computer tries shots out on a copy of the
table, a save keeps a shot by its angle and power, and tests need no luck.

Racked balls each sit up to 0.15 pixels from their place, so no two breaks are the same.
There is no spin.

`guideFor()` works out exactly where the cue ball first touches something.

## The computer

`think.js`:

1. `findPots()` lists every straight pot and how far the aim may stray (`margin`).
2. The best few, as many as the rival's `tries`, are played out on a copy. A pot is worth
   more if it leaves an easy next one, and nothing if it ends in a foul. Rivals with no
   tries just take the easiest, scratch or no scratch.
3. With no pot on, it looks for a shot that is fair and leaves little, if need be off a
   cushion.
4. The aim then strays by a random amount set by `error`.

Strengths were set with simulated games (the script is not in the repository). Percent won
by four made-up players, 16 games a figure, so read them loosely:

| Room | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Novice (error 0.04) | 69 | 56 | 56 | 50 | 19 | 6 | 31 | 13 | 0 | 6 | 0 | 0 |
| Casual (0.02) | 100 | 94 | 81 | 81 | 63 | 75 | 31 | 38 | 19 | 19 | 25 | 13 |
| Good (0.009) | 100 | 88 | 94 | 81 | 81 | 81 | 88 | 81 | 56 | 50 | 50 | 25 |
| Expert (0.005) | 94 | 100 | 94 | 94 | 94 | 94 | 88 | 94 | 81 | 75 | 44 | 38 |

The slowest choice took about 150 ms on a busy desktop machine. No person has play-tested
the rooms.

## Controls

Listed in [README.md](README.md). A finger covers what it points at, so on a touch screen
the table only aims, and the shot is taken with a button. Those buttons are hidden from a
mouse, which would spoil its aim on the way to them.

A hold shorter than about a tenth of a second counts as a stray click, not a shot.

In a tall window the table stands on end (`view.upright`), which makes it larger on a
phone. `toView()` and `toTable()` go between the two, and only `draw.js` and the pointer
need to know. In a short, wide window everything else goes beside the table.

## Code shape

| File | Holds |
|---|---|
| `physics.js` | The table, the balls and the guide. Never touches the page |
| `rules.js` | Fouls, groups, turns and winning. Never touches the page |
| `rooms.js` | The twelve rooms |
| `think.js` | The computer. Never touches the page |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, time and the journey |
| `draw.js` | The table |
| `ui.js` | Words, menus, input and fitting the screen |

`advance(dt)` is the only clock, so a menu stops everything by not calling it.

### Storage

| Key | Holds |
|---|---|
| `pool.scores` | Top five: name, score, room |
| `pool.name` | The last name signed |
| `pool.reached` | The last room that may be started from |
| `pool.journey` | The journey, with its table and any shot under way |
| `pool.duo` | The table for two players |

A shot is saved as it is struck, and played again if the page was closed, so closing it
does not take a shot back. A finished journey stays saved, marked `ended`, until it is
signed. If the page closes first, the next visit puts the score in the list under the last
name used. With storage blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **The power keys did nothing.** ↑ and ↓ set the power, but the only way to shoot set it
   back to zero first. Enter now shoots as set.
2. **A stray click cost a turn**, as did a right click, and a charge could not be dropped.
3. **Results depended on the frame rate**, though the code said otherwise.
4. **Every break could be repeated exactly**, so one good break won them all.
5. **The guide was up to 4 pixels out**, and the arrow keys turned the cue in steps of over
   a degree, too coarse for a long pot.
6. **R threw a game away** at one press.
7. **On a phone** balls were under 10 pixels wide, and a finger hid what it aimed at while
   the power was already rising.
8. **It needed a second person**, and had no score, levels or save.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **"Levels" are rooms** with a better rival, tighter pockets and another cloth.
- **The setting is light**: names and verses. A sport does not need more.
- **The top five is for journeys.** A game between two people has no score.
- **Simplified rules stay**: no called shots, no rail needed after a hit, groups may be
  decided by the break, and after a foul the cue ball moves only if it went down.
- **The 8 with your last ball in one shot wins**, in either order, as it always has here.
- **Quotations are from the King James Version**, some shortened.
- **The branch is `eight-ball-pool`**, for the game's name.
