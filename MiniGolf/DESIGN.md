# Mini Golf: design

## Concept

Putting on a small green, seen from above. Each of the twelve holes brings one new thing or puts
earlier ones together, and the fewest strokes for the round is the score.

## Mechanics

- **The ball** loses speed evenly as it rolls, and more in sand. It keeps 0.7 of its speed into a
  wall, a rock or the edge. It drops when it is over the cup at less than `CAPTURE_SPEED`.
- **Water** adds a stroke and puts the ball back where the putt was played from.
- **Levels:** `holes.js` holds all twelve. The first three are those of the first version. Then come
  a narrow gate, rocks, sand, a pond, a cup with walls on three sides, two rivers, a winding way,
  and two holes that mix them.
- **Par** was set with a simulated player whose aim is off by about 2 degrees and whose power is off
  by about 5%. Every hole can be done in less than its par, and a test plays all twelve to show it.
- **High scores** are for whole rounds only, so that all five are for the same twelve holes.

## Controls

See the table in [README.md](README.md). Only the length and direction of a pull count, and not
where it began, so the ball is never under the finger and the edge of the screen is not in the way.
After each putt the aim starts out pointing at the cup.

## Code

Plain scripts, loaded in this order. Only `draw.js` and `ui.js` touch the page.

| File | Holds |
|---|---|
| `holes.js` | `HOLES`: names, verses, pars and what lies on the green |
| `scores.js` | Storage and the top five. Checks all it reads |
| `game.js` | The rules, on one `game` object, and keeping the round |
| `draw.js` | The picture on the canvas |
| `ui.js`, `style.css` | Time, aiming, menus and layout |

`game.phase` goes `aiming` → `rolling` → `aiming` … → `sunk` → the next hole … → `over`. It is
`idle` with no round in hand.

`advance(ms)` cuts time into ticks of 4 ms, so a slow screen and a fast one give the same roll, and
the ball can never jump over a wall. `ui.js` calls it once a frame while the green is on show, so the
menu is a pause.

`--side` in `style.css` is the largest green that leaves room for the rest. In low windows, such as
a phone held sideways, everything else goes beside the green.

### Storage

| Key | Holds |
|---|---|
| `minigolf-scores` | Top five: `{ name, strokes }` |
| `minigolf-round` | The round in hand |
| `minigolf-name` | The last name used |

The round is saved when the ball is hit as well as when it stops, speed and all, so closing the page
does not take back a bad putt. A round that does not make sense is ignored. If storage is blocked,
the game remembers things until the page is closed. A finished round stays saved until its score has
been dealt with.

### Tests

`rules.spec.js` tests the rules, `mini-golf.spec.js` the page on a computer and
`mini-golf.touch.spec.js` on a phone. The first two stop the clock and move it themselves.

## Bugs fixed from the first version

- A click anywhere on the green was a putt, and cost a stroke.
- On a slow screen a fast ball could jump through a wall, and the same putt ended in another place
  than on a fast one.
- Power came from the distance to the ball, so near the edge there was no room for a full pull.
- One press of an arrow turned the aim by 3.4 degrees, which is a whole cup's width from the tee, so
  some putts could not be aimed at all with the keys.
- A hole was gone the moment the ball dropped, without a word on how it went.
- Closing the page lost the round.
- The canvas was a fixed size, blurred on sharp screens, and too wide for a phone without zooming out.

## Assumptions

- The name stays: "mini golf" is the common name of the sport and not a trademark.
- The holes carry names and verses from the Bible. The rules know nothing of them.
- Sand, water and rocks are new. Twelve holes of straight walls alone would be much alike.
- All holes can be practised from the start, as none is a prize to be earned.
- The best total of the first version (`minigolf-best`) was for three holes. It cannot be compared
  with a round of twelve, so it is not shown.
- There is no most strokes for a hole, as in the first version.
- Leaving a finished round without saving a name still keeps a top five score, under the name in the
  box or "Friend".
- Verses are from the King James Version, some shortened. They were checked by script against a
  digital copy.
