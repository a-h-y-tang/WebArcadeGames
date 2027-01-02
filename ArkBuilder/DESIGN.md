# Ark Builder: design

## Concept

A one-button game of timing on the building of Noah's ark (Genesis 6 and 7). Each timber has to be
dropped in line with the one below, and every slip leaves less to build on.

## Mechanics

- The yard is 400 units wide, whatever the size of the screen. A timber is `{ x, w }`, and its
  height is its place in `game.tower`, where 0 is the one the stage starts with.
- A drop keeps the overlap with the timber below and saws off the rest. Within `PERFECT` (6 units)
  it snaps into line and gains `REGROW` (8), up to the width the stage began with.
- Less than one unit of overlap is a miss, and a miss ends the game.
- **Levels:** the twelve stages in `stages.js` ask for 7 to 16 timbers. Each has its own width,
  speed and wind. Timbers quicken by 10 units a second with each one laid, up to `TOP_SPEED`.
- **Wind** makes the speed rise and fall around its usual value. It is the same for every timber,
  so it can be learned.
- **Points:** see [README.md](README.md).

## Controls

See the table in [README.md](README.md). Timbers drop when the finger or button goes down.

## Code

Plain scripts, loaded in this order. Only `draw.js` and `ui.js` touch the page.

| File | Holds |
|---|---|
| `stages.js` | `STAGES`: names, verses and numbers |
| `scores.js` | Storage: scores, stages reached. Checks all it reads |
| `game.js` | The rules, on one `game` object, and saving it |
| `draw.js` | The picture |
| `ui.js`, `style.css` | Time, menus, input and layout |

`game.phase` goes `building` → `cleared` → `building` … → `over`, and is `idle` with no game.

The rules keep no time of their own. `ui.js` calls `advance(ms)` once a frame while the yard is on
show, so any menu is a pause. Where a timber is follows from how long it has been moving, by a
formula, so a slow screen and a fast one play the same.

`fitYard()` in `ui.js` gives the canvas all the room the layout leaves, and shows more or less of
the height of the yard, never of its width. In low windows, such as a phone held sideways, the
numbers go beside the yard.

### Storage

| Key | Holds |
|---|---|
| `arkbuilder-scores` | Top five: `{ name, score, stage }` |
| `arkbuilder-save` | The game in hand, timber for timber |
| `arkbuilder-reached`, `-name` | Stages open, last name used |

A save that does not make sense is ignored. If storage is blocked, the game remembers things until
the page is closed. A finished game stays saved until its score has been dealt with.

### Tests

`rules.spec.js` tests the rules, `ark-builder.spec.js` the page on a computer and
`ark-builder.touch.spec.js` on a phone. The first two stop the clock and move it themselves.

## Bugs fixed from the first version

- A held Space dropped a timber at every key repeat, which usually ended the game.
- So did a second tap by accident, as the new timber was still at the wall.
- At the wall, perfect drops pushed the stack out of the yard, where no timber could follow it and
  no drop could be perfect any more.
- A timber could be sawn down to less than a pixel, which looked like a miss but was not.
- The timber moved on while the window was hidden, and there was no pause.
- The canvas was a fixed size, ran off low windows and was blurred on sharp screens.

## Assumptions

- The name stays. It is not an arcade title.
- The rules, the points for a timber and the first stage's speed and width are as they were. The
  game used to go on for ever, and quickened with the score instead of the timbers laid. It now ends at the twelfth stage, or at the first miss as before.
- The best score of the first version (`tower-stack-best`) is not carried over, because it came from
  a game without stages and has no name. It is left in the browser, unused.
- Leaving the result without saving a name still keeps a top five score, under the name in the box
  or "Friend".
- The numbers in `stages.js` were set with a simulated player, not with people. One who is about
  0.03 seconds out with each drop clears the early stages every time and the last one half the time.
- Verses are from the King James Version, some shortened.
