# Lost Coin — design notes

## Concept

A side-scrolling, run-and-jump platform game built on the parable of the lost
coin:

> "Or what woman, having ten silver coins, if she lose one piece, doth not light
> a candle, and sweep the house, and seek diligently till she find it?"
> — Luke 15:8

You play the woman of the parable, lamp in one hand and broom in the other,
searching four rooms of her house: the swept house, the courtyard, the storeroom
and the little alcove beneath the lampstand. Each room holds a number of silver
coins. Gather every one of them and the coin that was lost appears, shining, in
the alcove at the far end of the room — touch it and the room is finished.

The repository already had falling-block games, maze games, logic puzzles and
shooters, but no scrolling platform game at all, so this fills a genuinely empty
slot in the collection rather than re-skinning an existing one.

## Mechanics

### The world

Each room is a grid of 32 px tiles, 15 rows tall and 40–56 columns wide, written
in the source as ASCII art (`LEVELS` in `game.js`). The canvas shows 20×15 tiles
(640×480) and scrolls horizontally to follow the player; it never scrolls
vertically, so a room is always exactly one screen tall.

| Char | Meaning |
|---|---|
| `#` | stone — solid on every side |
| `=` | wooden beam — solid only from above, you can jump up through it |
| `w` | water channel in the floor — fall in and you lose a life |
| `P` | where the woman starts |
| `c` | silver coin (100 points) |
| `o` | oil jar (25 points, refills the lamp) |
| `~` | rolling water jar — a hazard that patrols its ledge |
| `m` | mouse — a faster hazard that patrols its ledge |
| `H` | sliding scaffold — a two-tile beam that slides back and forth |
| `.` | open air |

### Physics

Everything is expressed in pixels per millisecond (and gravity in px/ms²), so
the simulation is frame-rate independent, matching the other games in this repo.
`step(dt)` advances the world by `dt` milliseconds and is the single entry point
the tests drive.

- Gravity 0.0024 px/ms², terminal fall speed 1.0 px/ms.
- Running: acceleration 0.0022 px/ms², top speed 0.30 px/ms, friction 0.0026
  px/ms² when no direction is held.
- Jump 0.72 px/ms upward — an apex of about 108 px, a little over three tiles.
  Releasing the jump key while still rising cuts the remaining climb to 35 %,
  so taps give small hops and holds give full jumps.
- Coyote time of 90 ms after walking off a ledge, and a 120 ms jump buffer
  before landing, so jumps feel forgiving rather than frame-perfect.
- `step(dt)` integrates in slices of at most 8 ms, so even a terminal-velocity
  fall moves less than a tile at a time and can never tunnel through a beam.
- Collision is tile-based AABB: the horizontal move is resolved first, then the
  vertical one. Beams and scaffolds are one-way: they only stop a player who is
  falling and whose feet were above the surface before the move, which is what
  lets you jump up through a shelf and land on it.
- A player standing on a sliding scaffold is carried along with it.

### Lamp oil

The lamp is the game's clock. Oil starts at 100 and drains over 95 seconds. The
lit circle around her shrinks with it, from 330 px down to 130 px, and beyond
that circle the room is dimmed rather than blacked out — enough to platform by,
not enough to search by — so a low lamp is both a warning and a handicap. An oil
jar refills 40. If the oil reaches zero the lamp gutters out and you lose a
life.

### Losing a life, and winning

Touching a hazard, falling in a water channel or running the lamp dry costs one
of three lives and restarts the room with its coins and jars restored; the score
carries over. At zero lives the game is over. Finishing a room scores 250 plus 5
for every unit of oil left in the lamp. Finishing the fourth room wins the game.

### What the screen tells you

The room is drawn in world space and then the lamplight is laid over the top:
a radial gradient centred on the flame she carries, plus a warm additive glow,
with a reddening pulse once the oil drops below a quarter. Beyond the lit
circle the room is dimmed rather than blacked out, so the shape of a ledge can
be made out even where the colours cannot.

Three small signals keep the player oriented: a spark where a coin or jar was
picked up, a red wash and a "Seek again" line when a life goes, and - the
moment the room is swept - a banner saying the lost coin is shining in the
alcove, with a coin-and-arrow marker at the edge of the screen pointing the way
while the alcove is off camera.

### Controls

| Input | Action |
|---|---|
| ← / → or A / D | run left and right |
| Space, ↑ or W | jump (hold for a higher jump) |
| P | pause / resume |
| R | restart the current room |
| Space / click Start | start the game from the title screen |

## Level design, and how it is checked

The rooms were laid out with a small Python helper (kept out of the repo) that
drew the tiles, then checked the result. The same checks are in the Playwright
suite, over the `LEVELS` data the page exposes:

- rows are all the same width, the border is stone (the floor row may also hold
  water), and only legal characters appear;
- exactly one spawn and one alcove per room, and at least five coins;
- hazards, the spawn and the alcove all stand on something solid;
- a sliding scaffold's whole travel is clear of stone and hangs in the air;
- every coin, oil jar and the alcove is reachable. Reachability is a flood fill
  over "standing places" (an open tile with support directly below it) where the
  player may walk to a neighbour, hop up to two rows while crossing up to three
  columns, or step off an edge and fall. The jump physics above comfortably
  clear a two-row, three-column hop, so the model is a conservative one: if the
  flood fill says a coin is reachable, the real player can get to it.

The last test in the suite goes further and plays each room. A search bot
starts where the woman starts and, from every standing place it has found,
tries walking and jumping left and right at a spread of take-off times and hold
lengths, running each attempt through the real `step()` physics; whatever tile
it lands on becomes the next place to search from. Coins it touches are
gathered exactly as a player's would be, hazards are taken off the board (the
bot is checking the geometry, not its reflexes) and a fall into water simply
fails that attempt. A room passes only if the bot finishes holding every coin
and every oil jar, and standing in the alcove. Each room takes it a few hundred
simulated attempts and about a fifth of a second.

## Assumptions

The task left some things open. These are the choices made, with the simpler
reading taken each time:

- **One game per browser tab, no build step.** `index.html` + `style.css` +
  `game.js` opened straight from the file system, like every other game here.
  `game.js` is a classic script, so its top-level state (`player`, `level`,
  `LEVELS`, `state`, `step`, …) is reachable from `page.evaluate`, which is how
  the tests drive the simulation.
- **Four hand-designed rooms rather than endless generation.** Designed rooms
  can be checked for solvability, which a generator cannot be, and the parable
  is about a house with a finite number of rooms to sweep.
- **The lost coin is the alcove, not a hidden tile.** "Collect every coin, then
  the lost one appears at the alcove" keeps one clear completion rule per room
  instead of a search mechanic that could strand a player.
- **Hazards are dodged, never squashed.** You cannot attack the mouse or the
  rolling jar; there is no attack button at all. Nothing in the game is harmed.
- **Progress is not saved.** Only the best score is kept, in `localStorage`
  under `lostcoin-best`, matching the other arcade games in the repo.
- **Lives restart the room, not the game.** Losing a life restores the room's
  coins and jars and keeps the score, which is the gentler of the two readings.
- **No touch controls.** There is an open pull request on this repository that
  adds touch controls to every game at once; adding a one-off scheme here would
  only conflict with it.
