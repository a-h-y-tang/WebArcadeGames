# Sparrow's Garden — design notes

*"Are not two sparrows sold for a penny? Yet not one of them will fall to the
ground outside your Father's care." — Matthew 10:29*

## Game concept

A maze **dot-muncher** on an HTML5 canvas. You are a sparrow hopping along the
gravel paths of a walled kitchen garden, pecking up every scattered seed. Four
garden cats prowl the same paths looking for you. Peck one of the four
**sunflower heads** in the corners and the cats turn shy for a few seconds —
reach one then and it scampers home to the shed. Clear every seed and the
sparrow moves on to the **next garden on the estate**: a fresh layout with
quicker cats and a shorter spell of shyness.

This is the maze-chase shape the collection was missing: the repository already
has maze *shooters* (Berzerk), maze *drivers* (Rocks of the Wild Goats), block-pushing mazes
(Pengo, Ark Loading) and a snake (Lost Sheep), but no seed-collecting maze
chase.

Nothing is harmed in the garden: cats that catch the sparrow simply startle it
home (a life), and shy cats that the sparrow reaches run back to the shed. The
theme is the goodness of creation and God's care for the smallest bird.

## The twelve gardens

`GARDENS` holds twelve named layouts, walked in order and then from the top
again, so the game always has somewhere new to go:

| # | Garden | To clear |
|---|---|---|
| 1 | The Kitchen Garden | 204 |
| 2 | The Walled Orchard | 189 |
| 3 | The Olive Terrace | 191 |
| 4 | The Vine Rows | 185 |
| 5 | The Fig Court | 210 |
| 6 | The Herb Knot | 194 |
| 7 | The Cedar Walk | 194 |
| 8 | The Lily Field | 200 |
| 9 | The Mustard Hedge | 201 |
| 10 | The Wheat Furrows | 189 |
| 11 | The Pomegranate Walk | 194 |
| 12 | The Brook Garden | 194 |

`gardenFor(level)` is simply `GARDENS[(level - 1) % GARDENS.length]`, so garden
13 is The Kitchen Garden again — but by then the cats are at their cap and
shyness is down to its floor, so the same paths play very differently. The
garden's name is shown in the HUD and announced on the overlay between gardens.

Every garden is the same **19 × 21 grid of 24 px cells** (canvas 456 × 504).
Keeping one size for all twelve means the canvas, the cats' scatter corners and
all the drawing code stay fixed; only the walls, the seeds and the berry patch
move. Each layout satisfies the invariants the test suite asserts for *all*
twelve, not just the first:

* enclosed by a wall on all four sides;
* left–right symmetric in its walls;
* no dead ends — every open cell has at least two exits, so the sparrow is
  never trapped in a stub;
* every open cell reachable from the sparrow's start;
* the four scatter corners `(1,1) (1,17) (19,1) (19,17)` are open;
* exactly one `S`, four `C` on one row spaced two apart, one `B`, four `o`.

Gardens 2–12 were produced by a generator (kept out of the repository) that
lays a grid of hedge blocks separated by one-cell corridors, opens some blocks
and closes some corridors at random, and throws away anything the checker above
rejects; the survivors were then filtered on shape — many small hedge blocks,
no slab bigger than twelve cells, no straight run longer than seventeen — and
the twelve best were hand-picked and named. The names are garden plants of
scripture: olive, vine, fig, cedar, lily, mustard, wheat, pomegranate.

## Board

Each layout is a string array compiled into a numeric `grid`:

| Tile | Value | Meaning |
|---|---|---|
| `WALL` | 0 | hedge / garden wall |
| `PATH` | 1 | open gravel, nothing on it |
| `SEED` | 2 | a seed worth 10 |
| `SUNFLOWER` | 3 | a sunflower head worth 50, turns the cats shy |

In the source, `S` marks the sparrow's start, the four `C` cells the cats'
place in the shed, and `B` the bare patch of earth where a berry ripens. None of
those cells carries a seed, so collecting a berry can never be confused with
collecting the seed under it. `berryCell` is read from the `B` in whichever
garden is being laid out, rather than being a fixed constant, because the bare
patch moves from garden to garden.

## Movement model

Logic is **cell-stepping**, rendering is smooth. Every mover is
`{ r, c, dir, prog }` where `prog` is 0…1 of the way into the cell it is
heading for, so its continuous position is `c + dir.dc * prog`. `advance(m,
speed, dt)` walks the mover forward `speed * dt / 1000` cells, re-deciding the
direction each time it lands exactly on a cell (`prog === 0`). Cell-aligned
decisions keep the game deterministic and let the tests step time by hand.

* **Sparrow**: a key press, a swipe or a d-pad tap sets `want`; at each cell the
  sparrow takes `want` if that way is open, else carries on in `dir`, else
  stops. So you can turn early and the turn is taken at the next corner.
* **Cats**: at each cell a cat scores every open neighbour except a reversal
  (reversing is allowed only when there is no other way) by squared distance to
  its current target, and takes the best; ties break up, left, down, right.

Collision is measured in continuous coordinates — a cat catches the sparrow when
it is within half a cell on both axes — so the two cannot slip through each
other mid-corridor.

## Cat modes

| Mode | Behaviour |
|---|---|
| `scatter` | heads for its own corner of the garden |
| `chase` | heads for its target cell (below) |
| `shy` | runs for the neighbour *furthest* from the sparrow, at half speed |
| `home` | sitting in the shed for `HOME_MS`, harmless and still |

Targets, in the spirit of the arcade original: **Tabby** aims at the sparrow's
cell; **Ginger** four cells ahead of it; **Smoke** at the cell two ahead of the
sparrow reflected through Tabby; **Snowy** chases only inside eight cells and
otherwise returns to her corner.

The mode schedule runs per garden — scatter 5 s → chase 20 s → scatter 5 s →
chase for the rest of it. Losing a life re-places everybody but does not rewind
that schedule, so a death cannot be used to farm a fresh scatter. Eating a
sunflower turns every cat that is not `home` shy for `SUNFLOWER_MS` (7 s at
garden 1, 800 ms less per garden, floor 2.5 s) and resets the shoo chain, which
pays 200, 400, 800, 1600.

## Scoring

Seed 10 · sunflower 50 · shooed cat 200 doubling · berry 100. A berry appears on
the bare patch once 60 seeds have gone in a garden and stays for 8 s. Moving on
to the next garden keeps the score and raises the level: cats gain 0.4 cells/s
per garden (capped at 6.5) while the sparrow stays at 5. Three lives; the best
score is kept in `localStorage` under `sparrows-garden-best`.

## Controls

| Input | Action |
|---|---|
| Arrow keys / **W A S D** | Hop up, left, down, right |
| On-screen d-pad | Hop that way (phones and tablets) |
| Swipe on the garden | Hop that way (touch screens) |
| **P** or the ❚❚ button | Pause / resume |
| Any direction key, a swipe, **Space**/**Enter**, or **Start** | Begin play |

A swipe shorter than 18 px counts as a tap and is ignored; longer ones take
whichever axis moved further. `swipe(dx, dy)` is its own function so the tests
drive it without synthesising touches, and the touch listeners only translate
events into a call to it.

## Phones and browsers

The game is one plain page with no build step, so it opens from the filesystem
in any current browser; everything it uses (canvas 2D, `requestAnimationFrame`,
`localStorage`, touch events) has been standard for years, and a browser with
`localStorage` switched off only loses the saved best score — `loadBest()` and
`saveBest()` both swallow the exception.

On a phone the shared `../shared/touch-controls.js` layer does the rest:

* a **d-pad** under the garden that sends the same arrow keys the game already
  listens for, plus a **❚❚** pause button, so the game needs no separate mobile
  input path;
* **swipes across the canvas**, handled by the game's own `swipe()`;
* a **tap on the overlay** to start, so the first touch does not have to find
  the Start button;
* the page **zoomed out to fit**, by widening the layout viewport rather than
  scaling the canvas, so canvas coordinates are untouched;
* the keyboard wording on screen rewritten for touch, and the keyboard hint
  paragraph replaced by one about swiping and the arrows.

Two things are worth knowing about the CSS. The touch layer fits the page by
**widening the layout viewport**, so an iPhone 13 reports `innerWidth` of about
709 px in portrait and 1536 x 710 on its side — not 390. A `max-width: 460px`
breakpoint therefore never fires on a phone, and one written for a phone would
be dead code. So:

* the narrow breakpoint (`max-width: 460px`) is there for a **small desktop
  window**, or a phone with the touch layer turned off by `?touch=0`, where the
  five stats wrap instead of squeezing and the rules drop a type size;
* the landscape breakpoint is `(orientation: landscape) and (max-height: 760px)`,
  chosen to catch that 710 px layout height. The garden is 504 px tall and will
  not shrink without blurring, so the decorative verse and some padding give up
  their height instead, which brings the bottom of the garden from 719 px (just
  off screen) to 627 px (comfortably on it). A test asserts that.

Nothing is hidden on a phone that a desktop player can see, apart from the verse
when the phone is on its side — and it is still in the README and on the title
overlay.

`tests/sparrows-garden.touch.spec.js` runs in the repository's `iphone`
Playwright project (an iPhone 13 with touch only, no keyboard) and plays the
game through the d-pad and swipes; `tests/sparrows-garden.spec.js` runs in the
desktop project.

## Code shape

One classic (non-module) script, `game.js`, exactly like the other games here,
so the Playwright suite can read and poke the globals (`grid`, `player`, `cats`,
`score`, `lives`, `level`, `state`, `seedsLeft`, `gardenName`, `berryCell`) and
call the seams (`startGame()`, `stopLoop()`, `tick(dt)`, `advance()`,
`chooseCatDir()`, `catTarget()`, `openAt()`, `swipe()`, `gardenFor()`).
`requestAnimationFrame` only ever calls `tick(dt)`, so tests call `stopLoop()`
and then step time themselves.

* `index.html` — HUD, canvas, overlay, rules, the touch-controls call.
* `style.css` — garden palette, no framework, phone breakpoint.
* `game.js` — the twelve gardens, movement, cat AI, scoring, rendering.
* `tests/sparrows-garden.spec.js` — the desktop Playwright suite.
* `tests/sparrows-garden.touch.spec.js` — the phone suite.

## Assumptions

Decisions taken without being able to ask, per the simpler-interpretation rule:

1. **Branch name.** The task asks for a branch named after the game, so the work
   is on `sparrows-garden`.
2. **All twelve gardens are the same 19 × 21 size.** A per-garden size would
   mean a resizing canvas, moving scatter corners and re-tuned drawing for no
   gain in play, so the grid is fixed and only the walls change.
3. **Gardens cycle rather than end.** After The Brook Garden the game returns to
   The Kitchen Garden instead of stopping, because the difficulty curve (cat
   speed, shyness) already carries on rising and a hard ending would throw away
   a good run.
4. **The generator is not committed.** It was a one-off authoring tool; what
   matters to the game is the twelve layouts and the invariants, and those
   invariants are asserted in the test suite for every garden.
5. **No wrap-around tunnels.** The classic side tunnels are left out so each
   garden is a closed walled plot — fewer edge cases, and the walls are part of
   the theme.
6. **No shed door logic.** Cats start on four open path cells in the middle of
   the garden rather than inside a box with a one-way door, and a shooed cat is
   simply parked there for 3 s. This drops a whole state machine for no loss in
   play.
7. **Death is instant.** Losing a life re-places the sparrow and the cats
   straight away instead of playing a death animation, so time never has to be
   "frozen" mid-frame.
8. **Shy cats flee by maximum distance**, not pseudo-randomly as in the
   original, keeping the AI one deterministic function.
9. **One berry per garden, on the garden's own bare patch**, after 60 seeds,
   rather than a per-level fruit table.
10. **Cats are never hurt and never hurt the sparrow** — "caught" costs a life
    and "shooed" sends a cat home, which keeps the game inside the repository's
    content policy.
