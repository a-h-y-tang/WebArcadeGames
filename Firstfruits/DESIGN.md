# Firstfruits — design

## Concept

A tumbling-tile arcade puzzle themed on bringing the firstfruits of the harvest
into the Lord's storehouse (Exodus 23:19; Malachi 3:10, *"Bring the whole tithe
into the storehouse"*; Nehemiah 10:35–37, where the people pledge to carry the
firstfruits of the ground and of every tree to the house of the Lord).

Baskets of produce — barley, grapes, olives, figs and pomegranates — come
tumbling down a wooden chute from the threshing floor. The player runs a wicker
**tray** across the foot of the chute, catches what falls, and sets each basket
down in the **storehouse** bins below. Three or more of the same kind in a line
— across, up, or on the slant — are *gathered in*: the storehouse keeper carries
them away and everything above settles down into the gap.

The ruleset is the "catch-and-sort" family (a chute, a holding tray of limited
depth, and a match-three well that the player fills deliberately rather than
being dealt). Nothing in this repository works that way. The nearest
neighbours are different genres: **Manna Catch** is pure reflex catching with no
board at all; **Breastplate Gems** swaps stones on a board the player never
fills; **Columns**, **Pill Drop** and **Blob Drop** drop pieces the player
cannot refuse, hold, or re-order. The novelty here is the *tray* — a
five-deep buffer between the falling tiles and the board, which turns a reflex
game into a sorting problem: what you catch, the order you catch it in, and
what you throw back all decide what the storehouse looks like.

## Mechanics

### The chute

Five lanes run down a chute drawn in perspective (narrow at the threshing floor,
wide at the player's feet). Baskets appear at the top of a random lane and
travel straight down it; `depth` runs 0 at the top to 1 at the tray. Each wave
they fall faster and appear more often.

### The tray

The tray sits at the foot of one lane and holds up to **five** baskets, stacked
in the order they were caught. `tray[0]` is the bottom of the stack.

- A basket that reaches the foot of the tray's lane is caught and added to the
  top of the stack.
- A basket that reaches the foot of any other lane — or of the tray's lane while
  the tray is full — is **spilled**: it costs one of the player's three spare
  trays, and the game ends when they run out.
- **Set down** releases `tray[0]`, the basket at the bottom of the stack, into
  the storehouse column under the tray. A column that is already five deep
  refuses the basket and nothing is lost.
- **Throw back** sends the basket on top of the stack back up the chute, where
  it leaves play. It is free: an unwanted basket costs points only by the lines
  it stops you making.

### The storehouse

Five columns, five bins deep, filled from the bottom up. After a basket is set
down, the keeper looks for **lines of three or more of the same kind** along the
four axes — horizontal, vertical, and both diagonals. Every basket in such a
line is gathered in at once, the columns above settle down to close the gap, and
the keeper looks again: a settling that makes a fresh line scores as a **chain**,
each link worth more than the last.

A line is scored by its length and its direction:

| Length | Base |
|---|---|
| 3 | 50 |
| 4 | 150 |
| 5 | 400 |

| Direction | Multiplier |
|---|---|
| Across | ×1 |
| Up | ×2 |
| Slanted | ×3 |

The total is `base × direction × chain`, where `chain` is 1 for the lines the
set-down itself makes, 2 for lines made by the settling, and so on.

### Waves

Each wave asks for a number of lines gathered in: **wave 1 wants 3**, and each
wave after that wants one more. Meeting the goal pays a bonus of
`100 × wave`, empties the chute, the tray and the storehouse, and the next
wave begins — faster, and with baskets coming thicker.

## Controls

| Action | Keyboard | Pointer |
|---|---|---|
| Move the tray | `←` `→` or `A` `D` | move across the board |
| Set a basket down | `↓`, `S` or `Space` | click / tap |
| Throw a basket back | `↑` or `W` | right-click |
| Pause / resume | `P` | — |
| Start / restart | `Space` or `Enter` | **Start** button |

## Code shape

`game.js` is a single classic (non-module) script, like the other arcade games
here, so its state and logic are reachable from the Playwright tests as plain
globals. All motion is expressed per second and advanced through `step(dt)`, so
tests can simulate frames deterministically without leaning on
`requestAnimationFrame` wall-clock timing.

- **State** — `state` (`idle` | `running` | `paused` | `over`), `score`, `best`,
  `wave`, `trays` (spare trays, i.e. lives), `linesGathered`, `goal`.
- **World** — `tiles` (baskets in the chute: `{lane, depth, kind, dir}`),
  `tray` (array of kinds, bottom first), `trayLane`, `well` (five arrays of
  kinds, each bottom-up).
- **Pure logic** — `findLines(well)` returns every line of three or more as
  `{cells, kind, dir, len}`; `collapse(well)` settles columns; `lineScore(len,
  dir, chain)` prices a line. These are side-effect free, so the tests check the
  rules directly rather than inferring them from pixels.
- **Randomness** — `seedRng(n)` installs a small deterministic generator used
  for lane and kind choice, so a test can fix exactly which baskets fall.

## Assumptions

The task left some things open; these are the choices made, each the simpler
reading:

1. **Baskets fall straight down one lane.** Some games in this genre let tiles
   drift sideways as they fall. Straight lanes keep the chute readable and the
   tray's job about planning rather than tracking.
2. **A spilled basket costs a spare tray; a refused set-down costs nothing.**
   Only missing a basket is a mistake the player is charged for. A full column
   simply will not take another basket, which is pressure enough.
3. **Throwing back is free.** It is the player's escape valve for a basket they
   cannot use; charging for it would make a full tray unrecoverable.
4. **One goal shape per wave — lines gathered.** The arcade ancestors of this
   genre set a different kind of goal each wave (so many tiles, so many
   diagonals). A single, rising line count is simpler to learn and to show in
   the HUD.
5. **A wave clear wipes the storehouse.** The alternative — carrying a part-full
   storehouse into a faster wave — punishes good play, since the storehouse is
   fullest just as the goal is met.
6. **Five kinds of produce at every wave.** Fewer kinds early would make wave 1
   easier, but the HUD legend and the art stay constant this way.
7. **The board is one fixed size** (five lanes, five bins deep), as in the
   arcade ancestors. Difficulty comes from speed, frequency and the goal.
