# Lost Sheep &mdash; design

> &ldquo;What man of you, having an hundred sheep, if he lose one of them, doth not
> leave the ninety and nine in the wilderness, and go after that which is lost,
> until he find it?&rdquo; &mdash; Luke 15:4

## Game concept

A shepherd walks the pastures of Scripture gathering lambs. Every lamb he reaches
falls in behind him, so the flock grows longer and harder to steer, and the pasture
is only gathered when its quota of lambs is in the line. Twelve pastures &mdash;
each named for a shepherd passage, from Green Pastures to Rejoice With Me &mdash;
make the whole journey, and each one lays down more dry stone wall and quickens the
flock's pace.

It is the classic snake game underneath, and the code keeps the genre's internal
names so the logic stays easy to read: `snake` is the shepherd and the flock behind
him (index 0 is the shepherd himself) and `food` is the next lost lamb. There is
nothing to wager and nothing to harm &mdash; the only pressure is a long flock in a
narrowing pasture.

## Mechanics

**The pasture.** A **20&times;20 logical grid**. Every cell is drawn 25&times;25
pixels into a 500&times;500 canvas, so all game logic works in whole grid
coordinates and only the draw step converts to pixels. The canvas keeps that fixed
drawing size at every screen size; CSS scales it (see *Fitting the screen*).

**Walking.** The flock moves one cell per tick in the current direction. Reaching a
lamb prepends a new head without popping the tail, so the flock grows by one sheep;
any other step prepends and pops, so it slides forward.

**Gathering.** Each lamb is worth **10 points** and counts towards the pasture's
quota. Meeting the quota clears the pasture and pays a bonus of
**25 &times; the pasture number**, so the twelfth pasture is worth far more than
the first. Best score is kept in `localStorage`.

**What ends a walk.** Three things cost a search: walking off the edge of the
pasture, walking into a dry stone wall, or walking into the flock. The shepherd has
**three searches**. Spending one restarts the current pasture &mdash; fresh flock,
empty count, and the score put back to what it was when that pasture began, so
points only count once a pasture is finished. Spending the last one ends the game
and a new game starts again at the first pasture.

**Speed.** Each pasture sets its own pace in milliseconds per step, and within a
pasture the flock quickens by 4 ms for every lamb gathered, down to 40 ms faster
than the pasture's own pace (never below 60 ms). So the first pasture ambles at
150 ms and the twelfth runs at 90 ms and quickens from there.

**Where the lamb appears.** `randomCell()` collects every cell that is not wall and
not under the flock, then keeps only those the shepherd can actually walk to &mdash;
a breadth-first flood from his head across non-wall cells. A lamb can therefore
never appear inside a sealed pen, so no pasture can become unfinishable. (If a
pasture ever left no reachable cell at all, the open cells are used as a fallback
rather than returning nothing.)

**Direction buffering.** A single `pendingDir` slot holds the next turn, applied at
the start of the tick rather than on the key press. Two keys pressed between ticks
therefore cannot cancel into a reversal, and a direct reversal is rejected at input
time by comparing against `OPPOSITE[key]`.

## Controls

| Input | Action |
|---|---|
| Arrow keys or WASD | Steer the shepherd |
| Any arrow / WASD on a card | Start, carry on to the next pasture, or try again |
| P | Pause / resume |
| R | Start the current pasture over (costs no search) |
| On a phone: the d-pad, or a swipe on the pasture | Steer |
| On a phone: &#10074;&#10074; and R | Pause and start the pasture over |

## The twelve pastures

Quota and pace rise together, and the walls close in. Row 10, columns 8&ndash;15 is
kept clear of stone in every pasture, because that is where the shepherd sets out
walking right &mdash; a test enforces it.

| # | Pasture | Reference | Lambs | Pace | The walls |
|---|---|---|---|---|---|
| 1 | Green Pastures | Psalm 23:2 | 5 | 150 ms | open grass |
| 2 | Still Waters | Psalm 23:2 | 6 | 146 ms | two low banks |
| 3 | Paths of Righteousness | Psalm 23:3 | 7 | 142 ms | two standing walls |
| 4 | The Sheepfold | John 10:1 | 8 | 138 ms | the long walls of a fold |
| 5 | The Open Gate | John 10:9 | 9 | 134 ms | a wall split by a gate |
| 6 | Rocky Ground | Matthew 13:5 | 10 | 130 ms | boulders at the corners and the middle |
| 7 | The Hundredth Lamb | Luke 15:4 | 11 | 126 ms | a pen open on one side |
| 8 | Thickets of Thorn | Luke 8:7 | 12 | 122 ms | four thickets |
| 9 | Valley of the Shadow | Psalm 23:4 | 13 | 116 ms | two narrow passes |
| 10 | Mountains of Israel | Ezekiel 34:14 | 14 | 110 ms | ridges and a crag |
| 11 | The Shepherd's Search | Ezekiel 34:12 | 15 | 100 ms | walls to left and right, hedges between |
| 12 | Rejoice With Me | Luke 15:6 | 16 | 90 ms | a walled sheepfold with four gates |

Each pasture is data, not code: a name, a reference, a quota, a tick length, and a
list of wall rectangles `[x, y, width, height]` that `wallCells()` expands into grid
cells. Adding a thirteenth pasture is one more entry in `PASTURES`.

## State machine

```
idle ──► running ──► paused ──► running
            │
            ├──► cleared ──► running   (quota met, next pasture)
            ├──► lost ───► running     (a search spent, same pasture)
            ├──► over ───► running     (no searches left, back to pasture 1)
            └──► won                   (all twelve gathered)
```

Every card (overlay) routes through one function, `advance()`, which looks at the
state and does the only sensible thing: resume, go on, try again, or start a new
game. The arrow keys and the card's button share it, so the keyboard, the mouse and
the touch buttons can never disagree.

## Game loop

`requestAnimationFrame` drives the loop and compares `timestamp - lastTime` against
`speedMs()` each frame, instead of `setInterval`, which fires off-time when the tab
is in the background. The state is advanced only on a tick; the pasture is redrawn
every frame.

## Rendering

Each frame: the grass, the faint grid, the walls, the lamb (with a warm
`shadowBlur` glow so it is easy to spot), the flock from tail to neck, and the
shepherd last so he is never drawn over. A sheep is a cluster of five fleece puffs
with a dark face; the shepherd is a brown cloak with a crook; a wall cell is two
courses of rough stone with a shadow along its foot.

## Fitting the screen

The canvas is always 500&times;500 internally &mdash; one drawing size, no
device-pixel bookkeeping in the game logic &mdash; and CSS decides how big it is on
screen:

- **On a desktop** the pasture is `min(100%, calc(100vh - 250px), 500px)` wide and
  square (`aspect-ratio: 1`). The `100vh` term keeps the whole game inside a short
  window, so a 1024&times;640 or 800&times;600 browser never needs to scroll; the
  500px cap stops a big screen blowing the board up past its drawing size.
- **On a phone** the shared touch layer (`../shared/touch-controls.js`) adds a
  d-pad, a pause button and an R button, and zooms the page out until everything
  fits. The less room the heading and readouts take, the less it has to zoom, so
  under `html.tc-touch` the title, HUD and hint shrink, the verse moves onto the
  title card, and the pasture is capped at a **fixed 380 px** rather than a share of
  the layout width. That fixed cap matters: a width that is a percentage of the
  layout grows every time the layer zooms out, which makes the layer zoom out
  further &mdash; the board chases its own tail. With the cap, the page settles at
  about 92% scale with a board of roughly 350 device pixels, instead of the 68%
  zoom-out this game used before.

Swiping on the pasture steers, so the canvas sets `touch-action: none` to stop the
swipe scrolling the page.

## Persistence

| Key | Meaning |
|---|---|
| `snake-best` | the all-time best score (kept under its old name so existing players keep their best) |
| `sheep-pasture` | the furthest pasture reached, shown on the title card |

## Tests

`tests/lost-sheep.spec.js` runs in the desktop project and `tests/lost-sheep.touch.spec.js`
on an emulated iPhone 13. They were written before the code that makes them pass and
cover: the twelve pastures and their rising quotas and pace, the HUD readouts, that
the quota clears a pasture and pays its bonus, that the twelfth wins the game, that
a wall or an edge costs a search and restarts the pasture, that three searches end
the game, that a lamb never rests on a wall or out of reach, R, pause, direction
buffering, the furthest pasture being remembered, no scrolling at four window sizes,
and on the phone that the board is big and the page is barely zoomed.

Run them with `npx playwright test LostSheep/tests/`.

## Assumptions

Decisions taken where the brief left a choice. The simpler reading won each time.

- **Three searches, not one life.** Twelve pastures are a long way to come back from
  a single mistake, so a stumble costs one of three searches and replays the current
  pasture. Only the third ends the game.
- **Points are banked per pasture.** A failed attempt does not keep its points: the
  score returns to what it was when the pasture began. This keeps the score honest
  (no farming lambs then dying on purpose) and needs no extra screen furniture.
- **A new game always starts at the first pasture.** The furthest pasture reached is
  remembered and shown on the title card, but it does not unlock a jump ahead; that
  would need a level-select screen, which is more than this game needs.
- **The score is not reset by a new pasture**, only by a new game, so the score
  shown is always the score for the whole journey.
- **The old `snake-best` key is kept.** Renaming it would read as a wiped best score
  to anyone who has played before.
- **Walls cost a search rather than blocking the step.** Stopping dead at a wall
  would make the later pastures trivial; the hedge around the pasture has always
  been fatal, and a stone wall behaves the same way.
