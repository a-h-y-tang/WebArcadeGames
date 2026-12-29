# Zacchaeus Climb: design

An upward jumper on Luke 19:1-10. The code keeps the genre's names: `player` is
Zacchaeus, `platforms` are branches, and a `breakable` one is a dry twig.

## Concept

He bounces by himself and always to the same height, so the game is about
steering. It used to be one endless climb on three kinds of branch. It is now
twelve boughs, each with something new to deal with, and it has a top.

## Mechanics

### Motion

Speeds are in pixels per millisecond. Each step uses the exact formula for constant
gravity, so a bounce is as high at 30 frames a second as at 144. Frames longer than
16 ms are taken in pieces.

`land()` looks for branches his feet *passed* during the step, not ones they are
near at the end of it, so a slow frame cannot drop him through one.

### The tree goes round

The left edge joins the right. `wrapDelta()` gives the shorter way between two
points and `overlaps()` uses it, so when he is half off one edge he is drawn, lands
and picks figs on both sides.

### Boughs

Each entry in `STAGES` (`stages.js`) sets the length, the gaps, the width of the
branches, the share of each kind, figs, wind, the sky, and the verse shown at its
lookout.

| # | Bough | New |
|---|---|---|
| 1 | The Lowest Bough | Plain branches |
| 2 | The Dry Twigs | Twigs that give no bounce |
| 3 | The Swaying Limb | Swaying branches |
| 4 | The Young Shoots | Springy shoots, many figs |
| 5 | The Old Wood | Branches that bear him once |
| 6 | The Breeze off the Jordan | Wind |
| 7 | The Slender Boughs | Narrow branches |
| 8 | The Broken Side | Many twigs |
| 9 | The Dancing Leaves | Nearly everything sways |
| 10 | The High Wind | Stronger wind |
| 11 | The Thinnest Branches | Narrow, and many bear him once |
| 12 | The Top of the Tree | All of it together |

### Growing branches

`fillPlatformsUpTo()` grows branches above the view as it scrolls. Every branch is
placed so that he can get to it from the one below:

- the gap up is at most 95 px, and a bounce rises 107;
- `reach()` limits the distance across to 60% of what he can steer in that time,
  less the wind, plus a little for the width of the branch;
- a branch that breaks is never followed by a swaying one, since he could not wait
  for it;
- a twig is always an extra, level with a safe branch and clear of it.

The tests measure this over 20 seeds of every bough, and a simple bot climbs each
bough three times by steering alone, without losing the climb.

### Lookouts

A bough ends at a branch as wide as the tree. The view stops scrolling when the
lookout is in place, so the height a bough can give is fixed.

### Lives

`fall()` takes a life and sits him on the lowest branch in view for 0.9 s. Broken
branches grow back then, and also when he lands on any branch below them: without
that, the next branch up could be two gaps away and out of reach. If the branch sways, he rides it.

### Points and high scores

`score` is `bank` (earlier boughs and figs) plus the height on this bough. It never
goes down, and nothing climbed twice counts twice. At the top each life left is
worth 500.

The list holds five scores, best first; between equals the older stays ahead. A
score that makes it asks for a name. If the climb is left, or the page closed, before
one is given, the score is kept under the last name used.

## Controls

See the [README](README.md). Input ends up in `steering()`, which is -1, 0 or 1:
keys first, then the latest finger or mouse button held on the board.

Play can stop between a press and its landing, so menus ignore presses for the first
half second after a climb or a bough ends.

## Screens

`state` is `idle`, `running`, `paused`, `cleared` (on a lookout), `over` or `won`.
One card (`showScreen()`) serves for all but `running`.

`fitBoard()` makes the board as large as the window allows. Upright phones have the
touch buttons in a strip below it; in a short, wide window the figures move beside
it. The canvas is drawn at the screen's own resolution.

## Code layout

| File | Contents |
|---|---|
| `stages.js` | Sizes, the boughs, growing branches |
| `scores.js` | Everything saved in the browser, checked as it is read |
| `game.js` | The state of a climb and `step()` |
| `draw.js` | Drawing only |
| `ui.js` | Menus, input, fitting the screen, the main loop |
| `tests/zacchaeus-climb.spec.js` | The original rules |
| `tests/boughs.spec.js` | Boughs, branches, lives, scores, saves, window sizes |
| `tests/zacchaeus-climb.touch.spec.js` | Play on an emulated phone |

The scripts share the global scope, as in the other games here, so that the tests
can drive the engine directly.

### Saved in localStorage

| Key | Contents |
|---|---|
| `doodlejump-best` | Best score (the game's first name; kept for old saves) |
| `zacchaeusclimb-reached` | How many boughs are open |
| `zacchaeusclimb-scores` | The top five |
| `zacchaeusclimb-name` | The last name signed |

If the browser refuses storage, all of this is kept in memory until the page closes.

## Bugs fixed

1. An arrow key still held when he fell started a new climb at once, so the result
   was never seen.
2. The next branch could be too far across to reach.
3. A slow frame could drop him through a branch.
4. Bounces were higher or lower depending on the frame rate.
5. Half off one edge he was drawn, and could land, on that side only, then jumped
   to the other.
6. Letting go of A or D with Shift down left him steering that way. So did leaving
   the window.
7. The game did not start in a browser that blocks storage.
8. Facing left, both his eyes were drawn in the same place.
9. Ctrl+P paused the game, and Ctrl+A or Ctrl+D started it.
10. Leaving the window did not pause.
11. The board was a fixed 400 × 600: cut off in short windows and blurred on phones.

## Assumptions

- Twelve boughs replace the endless climb: more levels were asked for, and the story
  has an end. A best score from the endless game still counts as Best, since it was
  also in pixels climbed.
- The climb ends with Jesus calling him down (Luke 19:5). Points are for climbing
  only, and nothing suggests that the climb earned the call.
- Verses follow the NIV, some shortened.
- Closing the page ends the climb. Its score and the boughs it opened are kept, but
  it cannot be taken up again halfway.
- Colour is not the only sign of a branch's kind: each also has its own shape.
