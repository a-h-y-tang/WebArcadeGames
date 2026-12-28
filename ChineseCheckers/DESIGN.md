# Chinese Checkers — design notes

A classic two-player Chinese Checkers (Sternhalma) board game on an HTML5
canvas: you play the ten green pegs in the southern point of the star and race
them across to the northern point, while the computer brings its ten amber pegs
the other way. No build step, no dependencies — `index.html`, `style.css`,
`game.js`.

## Game concept

The board is a six-pointed star of 121 holes. Two of the six points are used:

- **South** (bottom point) — the player's ten green pegs, target: the north point.
- **North** (top point) — the computer's ten amber pegs, target: the south point.

Pegs are never captured. The whole game is about threading a path through the
other side's pegs: a peg standing next to yours is a stepping stone, and a long
chain of jumps can carry a peg from one end of the star to the other in a single
turn. First side to fill the opposite point wins.

## The board model

The star sits on a triangular lattice. Every hole has a row `r` (0–16 from the
top) and a half-column `u`, so that neighbouring holes in the same row are two
`u` apart and the rows interleave:

| rows | holes per row | what they are |
|---|---|---|
| 0–3 | 1, 2, 3, 4 | north point (10 holes) |
| 4–7 | 13, 12, 11, 10 | north half of the central hexagon + the NW and NE points |
| 8 | 9 | the waist of the hexagon |
| 9–12 | 10, 11, 12, 13 | south half of the hexagon + the SW and SE points |
| 13–16 | 4, 3, 2, 1 | south point (10 holes) |

1 + 2 + 3 + 4 + 13 + 12 + 11 + 10 + 9 + 10 + 11 + 12 + 13 + 4 + 3 + 2 + 1 = **121**.

Screen position is `x = cx + u * STEP / 2`, `y = cy + (r - 8) * STEP * √3 / 2`,
which is what makes the lattice equilateral; the NW/NE/SW/SE points come out of
the same formula without special-casing, and the four unused points stay on the
board as empty holes to travel through.

`STEP` is not a constant: `fitBoard()` picks it from the window and
`layoutHoles()` re-places every hole, so the same 121-hole model draws at any
size. See **A star that fits the screen** below.

The six lattice directions are the `(dr, du)` pairs
`(0, ±2)`, `(−1, ±1)`, `(+1, ±1)`. A **step** is one of those; a **jump** is
twice one of those, legal when the hole in between is occupied and the landing
hole is empty. Jumps chain: after landing you may jump again (and only jump —
you may not finish a chain with a step), and you may stop whenever you like.
Chains may not revisit a hole already visited in the same turn, which is what
stops a peg from bouncing between two pegs forever.

## Rules implemented

- A turn is either one step, or a chain of one or more jumps, with one peg.
- Pegs are never removed from the board.
- **Winning:** all ten of your pegs stand in the opposite point. A side also
  wins with nine pegs there when the point is completely full, the tenth being
  locked out by a peg parked in its own home — the standard answer to that way
  of blocking the other side forever.
- There is no stalemate: a step into an adjacent empty hole is always available
  somewhere on a 121-hole board holding 20 pegs.

## The computer player

The computer scores every legal move it has (all steps and all jump chains for
all ten of its pegs) and plays the best one. The score of a position is

```
progress   = Σ over its pegs of (how far down the board the peg has come)
spread     = small penalty for pegs straying sideways from the centre line
homebonus  = bonus per peg already in the target point, bigger for the deep holes
```

A move's value is the change in that score, so a five-link jump chain beats a
one-hole step unless the step tidies up a straggler. Ties are broken with a
seeded PRNG (`Math.random` is not used), so a test can fix `rngSeed` and get the
same game twice.

### Three levels

One set of heuristics, two dials. `slack` is how far below the best move the
computer will still pick at random; `reply` is the share of the player's best
answer it subtracts from a candidate.

| Level | `slack` | `reply` | How it plays |
|---|---|---|---|
| **Gentle** | 2.5 | — | Wanders. Any move within 2.5 points of the best will do, so it misses chains and leaves ladders standing. |
| **Steady** | 0.6 | — | Plays the best move it can see in one ply, picking at random only between moves that are all but equal. |
| **Keen** | 0 | 0.5 | Steady's shortlist, less half of the player's best reply — so it is reluctant to build a ladder the player can ride. |

Gentle is exactly the opponent the game shipped with, and it is the default, so
nobody's game changes unless they ask for another. The chosen level is kept in
`localStorage` under `chinese-checkers-level` and nothing else is stored: a
refresh starts a new game at the level you last picked.

A change of level takes effect on the computer's next move and touches nothing
else — the position, the move count and whose turn it is all stay as they were,
so a level can be changed in the middle of a game.

## A star that fits the screen

The board used to be a fixed 540 × 610 canvas stretched by CSS on anything
smaller, which left a phone with a blurry board and pegs too small to aim at.
Now `fitBoard()` picks the lattice to suit the window:

- The star is `12 × STEP` across (`u` runs −12 to 12 at `STEP/2` a unit) and
  `16 × STEP × √3/2` tall, plus a peg's radius and a 6px margin at each edge.
  Those two ratios are `W_UNITS` and `H_UNITS`, so the biggest `STEP` that fits
  is one division, not a search.
- Everything that is *not* the board — the page padding, heading, tagline, HUD,
  status line, rotate hint and the row of buttons — is **measured**, so the fit
  stays right whatever the shared touch layer hides or rewrites. The rules panel
  below the buttons is deliberately left out of the sum: it is there to be
  scrolled to, not to squeeze the board.
- `STEP` is clamped to 14…40. Forty is the size the board was drawn at, so a
  wide window gets the original board rather than a blown-up one.
- The canvas is sized in **whole pixels** and given the same size in CSS, so a
  click or a tap maps straight onto a hole with no scaling in between.
- Peg and hole radii, the ring on a destination, the outline's overhang and the
  highlight in a peg are all fractions of `STEP`, so the board looks the same at
  every size rather than keeping 15px pegs on a 14px lattice.

It refits on `resize`, on `orientationchange`, on `load` and on
`visualViewport` resize (the phone browser chrome sliding in and out).

## On a phone

The shared `../shared/touch-controls.js` layer is loaded with `fit: false`: the
star already sizes itself, and letting the layer widen the layout viewport would
only make the star chase the zoom and come out smaller, with the text shrunk
along with it. So the page stays at its natural scale and nothing is zoomed.

- **Tap a peg, tap a ringed hole** — the same two actions as a click, which is
  what the repository asks for. No floating button bar is added: New Game, Undo,
  Stop here and the level picker are page buttons under the star, in reach of a
  thumb.
- **Tap targets.** `holeAtPoint()` now claims half a lattice cell rather than a
  peg's radius, so a fingertip anywhere in a hole's own patch of board picks
  that hole. On a 390px screen `STEP` comes out at 28px — a 13-hole row cannot
  do better than about 30 on that width, so this is the board's ceiling rather
  than a comfortable number, and the tests hold it at 28.
- **Height is bought back from the chrome.** On a touch screen the tagline (it
  only repeats the rules) is hidden, the heading and page padding shrink, and
  the buttons go on one row, which is worth about 60px of star.
- **"Stop here"** is a new button, shown only part-way through a chain of jumps.
  Before it, a chain could be ended only with Esc or by tapping the peg again,
  neither of which a phone makes obvious. The status line says "tap Stop here"
  on a phone and "press Esc" on a desktop.
- **Sideways** there is very little height, so the star comes out at its
  smallest and a hint above the board suggests turning the phone upright.
  Nothing is disabled.

## Controls

The rules are the same on every input; only the way you reach them differs.

| Input | Action |
|---|---|
| Click / tap a peg | select it; legal destinations are ringed |
| Click / tap a ringed hole | move there (part-way through a chain, jump again) |
| Click / tap the selected peg again | deselect / end a jump chain |
| Arrow keys | move the keyboard cursor to the nearest hole in that direction |
| Space / Enter | select the peg under the cursor, or move to the cursor |
| Esc | deselect, or end a jump chain |
| `N` | new game |
| `U` | undo your last turn (and the computer's reply) |
| `D` | next level: Gentle → Steady → Keen → Gentle |
| Buttons | New Game, Undo, Stop here (mid-chain only), and the level picker |

## Code layout

`game.js` is one plain script with globals, like the other games here, so the
Playwright suite can reach the rules directly:

- **Board** — `HOLES` (121 entries with `id`, `r`, `u`, `x`, `y`, `zone`),
  `holeAt(r, u)`, `NEIGHBOURS[id][dir]`, `JUMPS[id][dir]`.
- **State** — `board` (hole id → `null | 'player' | 'cpu'`), `turn`,
  `selected`, `chain`, `history`, `winner`.
- **Rules** (pure, no drawing) — `legalDestinations(id)`, `jumpTargets(id)`,
  `movePeg(from, to)`, `pegsHome(side)`, `checkWinner()`.
- **Computer** — `allMoves(side)`, `scorePosition(side)`, `chooseMove(side)`.
- **View** — `draw()`, `holeAtPoint(x, y)`, `holeCentre(id)` (tests use this to
  turn a hole id into a click position), plus the HUD and status line.
- **Layout** — `fitBoard()` picks `STEP` from the window, `layoutHoles()`
  re-places every hole and resizes the canvas to match.
- **Levels** — `LEVELS`, `setLevel(name)`, `cycleLevel()`, `loadLevel()`.

## Testing

Two suites, both driving the real page with Playwright.

`tests/chinese-checkers.spec.js` runs in the desktop project. The board
model is asserted directly (121 holes, the row counts above, symmetry of the
points, adjacency and jump geometry), the rules are driven through clicks on the
canvas via `holeCentre`, and whole games are played out by seeding the board
with `setupPosition()` so that wins, blocked wins and jump chains can be reached
in a handful of moves instead of a hundred. Every test also fails on any
uncaught page error or console error. The polish added groups for the fit (the
canvas never reaches past the window, it is drawn 1:1 in whole pixels, the
lattice stays equilateral at every size, a resize refits without moving a peg),
for the Stop button, and for the three levels.

`tests/chinese-checkers.touch.spec.js` runs in the `iphone` project — an iPhone
13 with a touch screen and **no keyboard** — so it can only do what a finger can
do. It plays a step, a chain of jumps and a win by tapping the canvas, works
Undo, New Game, Stop here and the level picker by touch, and checks the things
that only go wrong on a phone: the page is not zoomed, the canvas is whole
pixels, `STEP` stays at 28 or more, every peg's centre reads back as itself,
the board and the buttons are above the fold, and sideways the star still fits
across with the rotate hint where it can be seen.

## Assumptions

- **Two players, not three or six.** The classic board seats up to six. Two
  players using opposite points is the simplest complete game and the only one
  that needs no choice of seating, so that is what is built. The other four
  points are drawn as empty holes and are legal to travel through.
- **The player always moves first**, playing the green pegs from the south
  point. Green goes "up" the board, which matches the way the board is drawn.
- **A jump chain may not include a step.** Once a peg has jumped, that turn is
  jumps only — the universal rule, and it keeps `movePeg` a single code path.
- **No "must jump if you can"** rule: a one-hole step is always allowed.
- **A peg may re-enter its own starting point.** Rather than forbid it, the
  blocked-win rule above decides the game if someone squats, which is less
  surprising than silently refusing a legal-looking move.
- **Short jumps only.** A peg hops over an *adjacent* peg into the hole directly
  beyond. The "super jump" variant, where a peg flies over a distant peg along a
  line and lands the same distance past it, is a different game and is not used.
- **No multi-level search in the computer player.** One ply, plus an optional
  look at the best reply on "Keen". A deeper search on a board with hundreds of
  legal moves per turn would stall the page, and one ply already plays a brisk,
  sensible race.
- **Unthemed.** `CLAUDE.md` asks for a Christian theme wherever a game can
  sensibly take one and allows classic board games to stay unthemed; a race of
  coloured pegs across a star gains nothing but decoration from a story, so it
  is left as the classic game, in the company of Checkers, Reversi and Gomoku.
### Taken during the polish

Decisions made without asking, as the task requires them to be recorded:

- **"More levels" means levels of play, not more boards.** Chinese Checkers has
  one board and always has — the star is the game. So the three levels are three
  strengths of opponent rather than three stages, and the effort went into the
  other half of the brief instead: making the board work on a phone.
- **Gentle stays the default.** It is exactly the opponent the game shipped
  with, so an existing player's game is unchanged until they pick another.
- **The level is remembered, the game is not.** A refresh starts a new game at
  the level last chosen. Saving a position would mean storing the board, the
  move history and the PRNG state, which nobody asked for.
- **An unknown stored level falls back to Gentle** rather than throwing, so a
  stale or hand-edited `localStorage` value cannot break the page.
- **The board never grows past `STEP = 40`.** A huge monitor gets the board at
  the size it was drawn for, centred, rather than a blown-up one — the pegs stop
  looking like pegs well before that.
- **The rules panel is outside the fit.** It is long, and counting it would
  leave the star tiny on a phone. The board, the HUD and the buttons fit the
  screen; the rules are scrolled to, which is what a rules panel is for.
- **Sideways on a phone is allowed, not blocked.** There is very little height
  in landscape, so the star comes out at its smallest and a hint suggests
  turning the phone upright, but nothing is disabled.
- **28px is accepted as the tap target on a phone**, below the 44px a guideline
  would ask for. A row of thirteen holes on a 390px screen cannot be given more
  than about 30px whatever the layout does, so the choice was between 28px holes
  and not having the game on a phone at all. `holeAtPoint()` claiming half a
  lattice cell means a finger has the whole of a hole's patch to aim at, not
  just the peg.
- **"Stop here" rather than a long-press or a double tap.** A visible button
  says what it does; a gesture has to be discovered. It also helps mouse
  players, who otherwise needed Esc.
- **The thumbnail is a board a few moves in**, with a peg picked up and its
  destinations ringed, rather than the opening position — it shows what the game
  looks like to play.
- **Branch name.** The polish lives on `chinese-checkers-polish`; the original
  game was built on the session branch `claude/compassionate-ramanujan-9o1yrq`.
