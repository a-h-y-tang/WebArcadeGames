# Living Water: design

## Concept

A race to lay pipe ahead of running water, on the theme of the water God gave from the rock. Pipes
come in a fixed order, and the player decides only where each one goes.

## Mechanics

- The board is nine squares by seven, with a queue of five pipes. A pipe goes on an empty square and
  cannot be moved.
- The water waits, then takes `pace` milliseconds through each pipe. It leaves a straight or a bend
  by its other opening and goes straight over a cross, once along each axis.
- **Levels:** the twelve places in `places.js` ask for 8 to 20 pipes, with less time in each. The
  spring moves about. Stones come in at the third place and palm trees at the fourth.
- **Points and waterpots:** see [README.md](README.md). Points from a try that spilled are taken
  back, so failing on purpose earns nothing. Those of the very last try count.

## Controls

See the table in [README.md](README.md). Pipes are laid when the finger or button goes down.

## Code

Plain scripts, loaded in this order. Only `draw.js` and `ui.js` touch the page.

| File | Holds |
|---|---|
| `places.js` | `PLACES`: names, verses, boards, targets and times |
| `scores.js` | Storage: scores, places reached. Checks all it reads |
| `game.js` | The rules, on one `game` object, and saving it |
| `draw.js` | The pictures on the two canvases |
| `ui.js`, `style.css` | Time, menus, input and layout |

`game.phase` goes `laying` → `flowing` → `cleared` or `spilled` → `laying` … → `over`. It is `idle`
with no game, and `waiting` for a game read back from the browser.

The rules keep no time of their own. `ui.js` calls `advance(ms)` once a frame while the board is on
show, so any menu is a pause. One long step gives the same result as many short ones.

`--cell` in `style.css` is the largest square that leaves room for the rest. The queue lies above
the board on upright screens and stands beside it on wide ones. In low windows, such as a phone held
sideways, everything goes beside the board.

### Storage

| Key | Holds |
|---|---|
| `livingwater-scores` | Top five: `{ name, score, place }` |
| `livingwater-save` | The game in hand, as it was at the start of its place |
| `livingwater-reached`, `-name` | Places open, last name used |

A save that does not make sense is ignored. If storage is blocked, the game remembers things until
the page is closed. A finished game stays saved until its score has been dealt with.

### Tests

`rules.spec.js` tests the rules, `living-water.spec.js` the page on a computer and
`living-water.touch.spec.js` on a phone. The first two stop the clock and move it themselves.

## Bugs fixed from the first version

- After "Next Level" the countdown never started, so the water came only if `F` was pressed.
- After a win, Reset left a Start button that did nothing.
- The water stopped at the target, so everyone who reached a level had the same score, although the
  game promised more for a longer channel.
- A held Space laid a pipe at every key repeat, and `Ctrl+D` and the like moved the cursor.
- The water ran on while the window was hidden.
- The cursor vanished once the water ran, although pipes could still be laid.
- The canvas was a fixed size, blurred on sharp screens and could not be read by a screen reader.

## Assumptions

- The name stays: it is a phrase from John 4:10 and not an arcade title. The design notes no longer
  name the arcade games of this kind.
- A game now ends, at the twelfth place or the third spill, because a high score needs an end.
- Pipes were drawn wholly by chance. They now come from a shuffled bag of thirteen with the same mix,
  so that no shape stays away for long.
- Laying over an earlier pipe is still not allowed, as in the first version.
- The first places are slower than the first version was, and the last ones harder. The times were
  set with a simulated player, not with people.
- Closing the page during a place starts that place over at no cost.
- Leaving the result without saving a name still keeps a top five score, under the name in the box
  or "Friend".
- Verses are from the King James Version, some shortened. They were checked by script against a
  digital copy.
