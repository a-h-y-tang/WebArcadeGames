# Creation Window — design notes

*"God saw all that he had made, and it was very good."* — Genesis 1:31

## Concept

A jigsaw puzzle on a single HTML5 canvas. Each level is a **stained-glass window**
painted procedurally in code — no image files — showing one of the days of
creation. The window is cut into interlocking jigsaw pieces, the pieces are
tipped out onto the workbench either side of the empty frame, and the player
drags them back into place. When the last piece clicks home the window lights
up and the verse for that day is shown.

Nothing in the game is timed against the player: the clock counts up so a
player can beat their own time, but it never runs out.

### Why a jigsaw

The collection already has sliding puzzles (Sliding Puzzle, 15 Puzzle, Klotski)
where tiles move on a grid. A jigsaw is a different thing: pieces are free on a
two-dimensional workbench, each piece has a unique cut outline, and placing one
is a matter of recognising the picture rather than planning a sequence of moves.
There was no jigsaw in the repository.

## The art

Every scene is drawn into an offscreen canvas (`SCENE_SIZE` square) once per
level, then used as the source image for the pieces. The painting style is
stained glass: flat panes of colour separated by dark "lead" lines, with a
lighter wash over the top half of the window so it reads as glass with light
behind it.

| # | Scene | Verse |
|---|---|---|
| 1 | Let there be light | Genesis 1:3 |
| 2 | The waters and the sky | Genesis 1:6-8 |
| 3 | Land, seed and fruit | Genesis 1:11 |
| 4 | Sun, moon and stars | Genesis 1:16 |
| 5 | Fish of the sea, birds of the air | Genesis 1:20-21 |

## The cut

For an `n x n` cut the window is divided into `n*n` square cells of side
`s = BOARD_SIZE / n`. Every internal edge gets a **knob**: a tab that bulges out
of one cell and into its neighbour. The direction of each knob is chosen by the
level's seeded random number generator, so a given scene and difficulty always
cut the same way (which keeps the tests deterministic) while "New cut" reshuffles
the seed.

Each piece's outline is built once as a `Path2D` in **assembled coordinates** —
the coordinates the piece would occupy if the window were complete. A piece is
then drawn, hit-tested and snapped purely through its **offset** from that home
position:

```
draw:      translate(piece.dx, piece.dy); clip(piece.path); drawImage(scene)
hit test:  ctx.isPointInPath(piece.path, x - piece.dx, y - piece.dy)
snap:      hypot(piece.dx, piece.dy) <= SNAP_RADIUS  ->  dx = dy = 0, locked
```

Keeping one path per piece and moving only the offset means there is no second
coordinate system to keep in step, and `isPointInPath` gives pixel-accurate
picking of the real knobbed shape rather than a bounding box.

Edges on the outside of the window are straight, so the finished window is a
clean square inside its frame.

## Layout

The canvas is `900 x 580`. The frame sits in the middle (`BOARD_SIZE` square);
the strips to the left and right of it are the workbench. On a shuffle, pieces
are dealt into a jittered grid of workbench slots, in a seeded random order, so
they are spread out rather than piled up. With the largest cut some overlap is
unavoidable — picking always takes the topmost piece under the pointer, and
picking a piece brings it to the front, so a buried piece is always reachable.

## Mechanics

- **Pick up** — pressing on a piece lifts it; it follows the pointer and is
  drawn with a shadow.
- **Drop** — releasing within `SNAP_RADIUS` (a third of a piece) of the piece's
  home snaps it exactly home and **locks** it. A locked piece cannot be picked
  up again, and locked pieces are drawn with their lead lines joined.
- **Loose drop** — releasing anywhere else just leaves the piece there. Pieces
  may be dropped on the frame; they do not block anything.
- **Hint** — sends the lowest-numbered unplaced piece home and locks it, and
  counts up a hint counter. Hints are always available; using them is the
  player's business.
- **Progress** — the HUD shows pieces placed, hints used and the clock. The
  clock starts when the first piece is picked up or nudged, not on load.
- **Finish** — when every piece is locked the window glows and the verse appears
  on a card at the foot of the glass, with a button to move on to the next
  window. The card is deliberately small and the veil behind it is thin: the
  finished window is the reward, so it stays on show. After the last scene the
  next window wraps round to the first.

## Controls

| Input | Action |
|---|---|
| Mouse drag | pick up a piece, drag it, drop it |
| Touch drag | the same (`TouchControls` turns touch drags into mouse events) |
| `Space` | select the next unplaced piece |
| Arrow keys | move the selected piece (hold `Shift` for fine, single-pixel steps) |
| `Enter` | place the selected piece if it is close enough to home |
| `H` | hint — send one piece home |
| `R` | shuffle the same cut again |
| `N` | new cut of the same window |
| `1` `2` `3` | easy (3x3), standard (4x4), hard (5x5) |

The keyboard scheme makes the whole game playable without a pointer: `Space`
walks through the pieces still loose, the arrows carry the chosen piece across
the workbench, and `Enter` presses it in.

## Code shape

`game.js` is plain script-scope JavaScript (no modules, no build step), so its
state and helpers are reachable from Playwright through `page.evaluate`. The
main pieces:

- `rng(seed)` — small deterministic generator, so a cut and a shuffle can be
  reproduced in a test.
- `paintScene(ctx, index)` — the stained-glass painters, one branch per scene.
- `buildPuzzle()` — chooses knob directions, builds a `Path2D` per piece.
- `shufflePieces()` — deals pieces to workbench slots.
- `pointerDown / pointerMove / pointerUp` — dragging.
- `tryPlace(piece)` — snap test, locking, win check.
- `draw()` — frame, ghost of the finished picture, loose pieces, held piece.

State a test can read: `pieces` (each with `row`, `col`, `dx`, `dy`, `placed`),
`placedCount()`, `gridSize`, `sceneIndex`, `hintsUsed`, `held`, `selected`,
`gameState`.

## Assumptions

Decisions taken without asking, in favour of the simpler reading:

1. **No piece rotation.** Pieces are always the right way up. Rotation would
   double the controls (and the frustration) for no gain on a touch screen.
2. **Pieces are square-cut with knobs**, not organic shapes: a classic
   "ribbon cut" jigsaw, which is what the tabs-and-blanks algorithm gives.
3. **The ghost picture stays visible** behind the frame at low opacity. A blank
   frame is the "real" jigsaw experience, but a faint guide keeps the game
   friendly for children, who are the audience for this collection.
4. **Three difficulties (9, 16 and 25 pieces).** Beyond 25 the pieces become
   too small to pick up with a finger on a phone screen.
5. **No high-score storage.** Nothing else in the collection writes to
   `localStorage`, so the clock and hint count are per-session only.
6. **Scenes advance in order** and wrap around; there is no scene picker beyond
   the "next window" button and `N` for a fresh cut of the current one. Keeps
   the HUD small enough for a phone.
7. **Snap radius is a third of a piece.** Loose enough to be forgiving with a
   finger, tight enough that a piece cannot snap into a neighbour's home.
