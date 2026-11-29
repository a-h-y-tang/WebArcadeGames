# Pearl of Great Price — design notes

## Concept

> &ldquo;Again, the kingdom of heaven is like unto a merchant man, seeking goodly pearls:
> who, when he had found one pearl of great price, went and sold all that he had, and
> bought it.&rdquo; — Matthew 13:45–46

A merchant travels the market roads looking for pearls. The player draws **one single
closed trade route** through every pearl laid out on the map, obeying the way each kind
of pearl must be passed:

- a **pale pearl** (white circle) must be travelled **straight through**, and the route
  must **turn** in at least one of the two cells next to it;
- a **dark pearl** (black circle) must be **turned on**, and the route must run
  **straight** through both of the cells either side of the turn.

Those are the rules of the Japanese pencil puzzle *Masyu*. Nothing of the puzzle's logic
is changed by the theme — the pearls, the roads and the merchant are only names and art.

The repository had no loop-drawing puzzle of this family (Slitherlink draws a loop around
numbered cells; here the loop runs *through* the clues), so the mechanic is new to the
collection.

## Board and coordinates

The board is a grid of cells, `rows` × `cols`, and the route runs between the **centres**
of orthogonally adjacent cells. Two boolean grids hold the route:

- `hEdges[r][c]` — the segment joining cell `(r, c)` to `(r, c + 1)`, `rows × (cols - 1)`;
- `vEdges[r][c]` — the segment joining cell `(r, c)` to `(r + 1, c)`, `(rows - 1) × cols`.

Everything else is derived from those two grids, so there is a single source of truth for
the player's route:

| helper | meaning |
|---|---|
| `hasEdge(r, c, dir)` | is there a segment leaving `(r, c)` in direction `U/D/L/R`? |
| `degreeAt(r, c)` | how many segments meet at that cell (0–4) |
| `cellType(r, c)` | `empty`, `straight`, `turn`, or `bad` (degree 1, 3 or 4) |
| `isSingleLoop()` | every cell has degree 0 or 2 and all travelled cells form **one** cycle |
| `pearlSatisfied(r, c)` | the pearl on that cell is on the route and passed lawfully |
| `isSolved()` | one closed loop, every pearl on it, every pearl lawful |
| `countRoads(map, limit, nodeCap)` | how many roads fit a map, counted up to `limit` |

A win is therefore judged on the *rules*, not on matching the route the generator drew.
Any lawful loop wins.

## Puzzle generation

Puzzles are generated at run time from a seed, so the same seed always builds the same
map (`buildPuzzle(cols, rows, seed)`), and the tests can lean on that.

1. **Draw a loop.** A loop through cell centres is exactly the boundary of a region of
   the *dual* grid — the `(rows - 1) × (cols - 1)` squares whose corners are four cell
   centres. The generator grows a random region of dual squares from a seed square,
   accepting a new square only when the region stays
   - **hole-free** (the complement, plus the outside, stays connected), and
   - **pinch-free** (no cell centre has the four dual squares around it in a
     checkerboard, which would give that centre four segments instead of two).

   The boundary of such a region is a single closed loop in which every travelled cell
   has degree 2 — a lawful Masyu loop, free of charge.
2. **Read the pearls off the loop.** Walking the loop in order, each travelled cell is
   straight or a turn. A straight cell may carry a pale pearl when at least one of its two
   loop neighbours turns; a turn may carry a dark pearl when both of its loop neighbours
   run straight. Those are precisely the cells whose clue the drawn loop would satisfy.
3. **Thin them out.** Dark pearls are always kept; pale ones are kept with a per-level
   probability, so the biggest board gives away less. Dropping pearls can never make the
   drawn loop unlawful, so the puzzle always has at least that one answer.
4. **Reject weak maps** and re-roll with the next seed: the loop must be long enough for
   the board, there must be a useful number of pearls of both kinds, and the pearls must
   be spread over most of the board's width and height rather than huddled in one corner.
5. **Count the roads that fit**, and keep looking until exactly one does (see below).

## Counting the roads that fit

A map with two answers is a weaker puzzle, so `countRoads(map, limit, nodeCap)` counts
them. It settles cells in reading order: at each cell the segments above and to the left
are already fixed, so only the two below and to the right are chosen, and a cell must end
with no segments or with two. That alone would still be a huge search, so:

- a pearl is read the moment its cell can take no more segments — the pale/dark rule
  prunes the branch there and then;
- a road may close only once every pearl is already on it and no pearls remain ahead
  (a union-find over the cells spots the closure);
- nothing may be laid after a road has closed, so a second loop is never counted.

Counting stops at `limit` answers, and `nodeCap` bounds the work; a capped count is
reported as such and never treated as proof.

Counting is the slow part, so the generator only counts maps whose loop is **pearl-rich**
(at least 70% of the travelled cells carry a pearl). That threshold came from measurement:
among sampled maps, the ones with a single answer carried a pearl on about 78% of their
loop against 55% for the rest. Each level is given a budget of maps it may count before
settling (`solveTries`), and the map records `roads: 1` only when a count proved it.

In practice, on the hardware this was written on:

| Level | maps with exactly one road | time to deal a map |
|---|---|---|
| Market road (7 × 7) | 12 of 12 sampled seeds | ~6 ms |
| Trade route (9 × 9) | 10 of 12 sampled seeds | ~440 ms (worst ~1.1 s) |
| Merchant's journey (11 × 11) | none found | ~110 ms |

The largest board is simply too roomy: a random loop there nearly always leaves a corner
of empty cells where the road can wiggle without touching a pearl, and no clue can be
placed to forbid it. The game therefore promises a single road only when it has counted
one — the status line says so — and otherwise lets any lawful road win.

## Drawing the route

**Mouse.** Press on a cell and drag into a neighbouring cell to lay a segment; keep
dragging to lay a whole run in one stroke. Whether a stroke draws or erases is decided by
the first segment it crosses (dragging onto an existing segment erases, like a pencil
rubbed back along its own line), which makes a wrong turn easy to take back. The right
mouse button always erases. Diagonal jumps and jumps that skip a cell are ignored, so a
fast flick of the mouse never leaves a broken route behind.

**Keyboard.** Arrow keys move the cursor. <kbd>Shift</kbd> + arrow lays (or lifts) the
segment in that direction and steps the cursor onto the next cell, so a route can be
walked out one key at a time. <kbd>Backspace</kbd> lifts every segment at the cursor,
<kbd>H</kbd> asks for a hint, <kbd>N</kbd> deals a new map, <kbd>R</kbd> clears the route.

The cursor box stays hidden until a key is actually pressed, so mouse players never see it.

## Feedback

Each pearl is drawn with a ring that shows its state: plain while the route has not
reached it, green once it is on the route and lawfully passed, red when the route is on it
but passes it unlawfully (a pale pearl turned on, a dark pearl run straight through, or a
dark pearl's run cut short). That turns the puzzle into a conversation rather than a
guess, and it is all local — no solver is consulted.

The HUD counts the pearls strung so far, the length of the route, and hints used. Hints
lay one missing segment of the generator's own loop (after lifting any of the player's
segments that would clash with it), so a hint is always a legal move towards *an* answer.

Winning shows an overlay and offers the next, larger map; the board refuses further edits
once solved.

## Levels

| Level | Board | Pearls kept | Maps counted before settling |
|---|---|---|---|
| Market road | 7 × 7 | every eligible pearl | 150 |
| Trade route | 9 × 9 | every eligible pearl | 60 |
| Merchant's journey | 11 × 11 | every dark pearl, most pale ones | 24 |

## Files

| file | contents |
|---|---|
| `index.html` | page shell, HUD, canvas, rules text |
| `style.css` | parchment-and-gold styling, overlay, responsive board |
| `game.js` | one plain script: constants, pure rules, generator, road counter, input, drawing |
| `tests/pearl-of-great-price.spec.js` | the Playwright suite the game was built against |

`game.js` is a classic script rather than a module, like the other games here, so the
rules and the board state are reachable from the test suite as plain globals.

## Assumptions

These were decisions taken without being able to ask; the simpler reading was chosen each
time and is recorded here.

1. **Any lawful loop wins.** The win check tests the Masyu rules against the player's own
   route and never compares it with the generator's loop. Where a map happens to allow a
   second lawful loop, that loop wins too.
2. **A single answer is promised only where it was proved.** The smaller boards are
   counted until exactly one road fits them; the largest board is given a budget too, but
   a random loop that size almost never has a single answer, so there it is usually left
   unproved and unclaimed. The alternative — making the player wait seconds for a map, or
   shrinking the biggest board — was judged worse than saying plainly what is known.
3. **The route need not visit every cell** — that is the standard rule for this puzzle;
   only the pearls must be visited.
4. **Pearls are the only clues.** No "crossed out" marks for cells ruled off the route;
   erasing by dragging back was judged enough, and it keeps one mouse gesture doing one
   thing.
5. **Three fixed board sizes** rather than a free size picker, matching the other puzzles
   in this repository.
6. **Canvas size 460 × 460**, as in the neighbouring puzzle games, with the cell size
   derived from the board so every level fills the same frame.
