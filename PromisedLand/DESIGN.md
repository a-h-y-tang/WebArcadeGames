# Promised Land: design notes

## Concept

A territory game. The field is 60x60 cells inside a border you own. You steer a **marker**
along the edge of your land, go out into the open to draw a **fence**, and own what the
fence closes off. Claim 75% of a land to clear it. A big field is worth more than a small
one, but a longer fence gives the whirlwind more to cross.

The player clears twelve lands from the book of Joshua. The game's name is a Bible phrase
and original to this collection, so it was kept.

## Files

| File | Holds |
|---|---|
| `lands.js` | the twelve lands: name, verse, water and rock, crops, colour |
| `scores.js` | everything in `localStorage`, checked when read |
| `game.js` | the rules; draws nothing |
| `draw.js` | the canvas |
| `ui.js` | figures, menus, keys, touch, fitting the screen, the main loop |

They are plain scripts that share globals, loaded in that order, so the game opens from
disk without a build. The tests use the same globals. `autoRun = false` stops the clock,
and `stepGame(DT)` and `tryStep(dx, dy)` move the game on.

## Mechanics

### The grid and the lattice

Two coordinate systems do all the work:

- **Cells** — `60 x 60`, each `10 x 10` units. `claimed[]` is one byte per cell.
  Anything outside the grid counts as claimed, which removes every
  special-case bounds check from the movement and flood-fill code.
- **Lattice points** — the `61 x 61` corners between cells. The marker, the
  foxes and every fence vertex live on lattice points and travel along lattice
  edges.

A lattice edge is flanked by exactly two cells. That pair decides everything:

| Flanking cells | Meaning | Marker may move there |
|---|---|---|
| both claimed | solid owned ground | no |
| one claimed | the boundary of your territory | yes — a free walk, no line drawn |
| neither claimed | open space | yes — this starts or continues a line |

So "you cannot draw along a line you already own" is not a rule in the code,
it falls out of the table. A corner of the frame has no open-on-both-sides
edge, so you genuinely cannot start a line from a corner.

A lattice point is a **boundary point** when any of its four surrounding cells
is claimed. Arriving at one while drawing closes the loop.

### Claiming

`closeLoop()` turns the fence into a set of blocked lattice edges and flood
fills the unclaimed cells, treating claimed cells as walls and blocked edges as
walls between neighbours. The fill therefore splits the open area into the
regions the new line carved out. Every region that does **not** contain a whirlwind
endpoint (or its midpoint) is claimed.

That single rule gives all the behaviour you want for free: the side the whirlwind is
on is always spared, a line that fails to separate anything claims nothing, and
cutting the whirlwind into a smaller and smaller pen is the natural way to play.

Sparing is deliberately generous: if the creature's two ends somehow land in
different regions, both are spared and the claim is worth nothing. Reaching
that state in play means the line went through the whirlwind, which is a death — but
the generous rule is what guarantees both of its ends stay on open ground, and
that invariant is the only thing keeping the creature from freezing solid
inside claimed territory.

Each claimed cell is worth 10 points, or 20 if every cell of the fence was drawn slowly.

### The lands

`ground` in `lands.js` lists blocks of water and rock. They are claimed from the start, so
the marker and the foxes walk round them like any edge, but `claimedPercent()` leaves them
out. Every block joins the border: an island would let a fence end on it and claim nothing.
`rules.spec.js` checks this, and that nobody starts off the edge or next to a fox.

| | Land 1 | Each land after | Land 12 |
|---|---|---|---|
| whirlwind, units/s | 70 | +8 | 158 |
| foxes | 2 | +1, up to 5 | 5 |

These are the numbers the game always had. Only the shapes are new, and that there is an end.

A bot in `tests/bot.js` plays each land with three lives. Of 20 tries it cleared 20 on
the first land, 12 to 19 on most others, and 8 on the hardest, Kedesh. It fences only
plain oblongs, so a good player should do better.

### Speeds

| Thing | Cells a second |
|---|---|
| marker on the edge, and fencing | 16 |
| marker fencing slowly | 8 |
| foxes | 11 |
| brushfire, after standing still for 0.35 s | 6 |

### Steering

`steer.held` lists the ways held down, newest last. At each lattice point the marker takes
the newest that is open. `steer.tap` keeps a press that came and went between two points.

The speed is set for a whole cell as the marker leaves a point. One cell drawn fast loses
the double points for that fence.

### The whirlwind

A rigid line that drifts, spins and changes length. A move is allowed if both ends stay on
open ground; otherwise it turns back with a small random kick. It breaks a fence by
crossing any part of it, including the part under the moving marker. The funnel is drawn
along that same line, so what you see is what touches you.

### The foxes

At each lattice point a fox keeps straight on three times in four, and otherwise takes the
way that closes on the marker. It never turns back unless it must. If a claim leaves it
nowhere to stand, it comes back at the point of the edge farthest from the marker.

### Drawing

The wilderness, the crops, the water and the rock are painted once for each land. The ground
is put together from them only when `groundVersion` changes, so a frame costs one image
and the things that move.

### Saved in the browser

| Key | Holds |
|---|---|
| `promised-land-scores` | up to five `{ name, score, land }`, best first |
| `promised-land-reached` | the last land that can be chosen |
| `promised-land-name` | the last name signed |
| `qix-best` | read only: the best score of the first version |

If the browser refuses storage, the same things are kept until the page closes.

## Bugs fixed

- Holding Shift only for the first step gave double points for a fence drawn at full speed.
- A tap shorter than one cell was lost while the marker was moving.
- With two arrows held, the marker stopped if the newer one was blocked.
- Leaving the window left keys stuck down and the game running.
- Space held at the end of a game or a land skipped the result.
- Ctrl+S, Ctrl+A and Ctrl+D moved the marker.
- A click anywhere on the board left the result screen.
- The board was always 600 pixels wide and blurred on sharp screens.
- Nothing said why a life was lost.
- The title verse came from a modern translation under copyright. All verses are now from
  the King James Version.
- "Qix" and the names of its parts are gone from the code. The one left is the old
  storage key.

## Assumptions

1. "Home screen" for the high scores means the game's own menu, as in the other games.
2. The game now ends, after the twelfth land. It used to go on for ever.
3. The border counts towards the 75%, as before. A land starts at about 6%.
4. The old best score is carried over, as points are counted the same way. It has no name,
   so it shows as the best but is not in the list.
5. There is always one whirlwind, and foxes never climb the fence.
6. A fire that has started stays where it is when you move on. It does not go back.
7. Starting from a later land starts at no points, so the whole journey scores most.
8. A game left from the pause screen, or by closing the page, has ended. Its score is kept
   if it is in the top five.
9. The review guide named in the task (skills.addy.ie) could not be reached. The review
   went over correctness, readability, architecture, security and performance instead.
