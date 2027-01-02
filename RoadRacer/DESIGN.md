# Abundance of Rain: design

## Concept

A road seen from above, in three lanes. Everyone on it goes the same way as the player, but slower,
and the road gets faster all the way to Jezreel. The theme is Elijah's run from Carmel to Jezreel ahead of
the storm (1 Kings 18:41–46): the cloud's shadow and the rain come up the board from behind.

## Mechanics

The board is 400 units by 600, and all numbers are in units and milliseconds.

- **The runner** moves sideways at 0.34, anywhere between the edges of the road.
- **Speed** rises evenly with the distance from Carmel, from 0.22 there to 0.55 at Jezreel.
- **Travellers** come one at a time, 140 to 230 units of road apart. Each goes down the board at 0.45
  to 0.8 of the speed of the road, up to 24 units off the middle of its lane. What it is, a cart, a
  camel, a donkey or a flock, is only for show.
- **Single file:** each stays at least 100 units behind the one in front, whatever the lanes. So no two
  are level, and there is always a way through.
- **A knock** is an overlap of more than 12 units both across and along. It ends the run.
- **Score:** a point for every 12 units of road since the start of the run.
- **Levels:** the twelve places in `places.js`. The first is 300 points long and each is 35 longer than
  the last. They follow each other without a stop. The twelfth has no end.

## Controls

See the table in [README.md](README.md). On the menu, `←` and `→` choose the place to start from.

## Code

Plain scripts, loaded in this order.

| File | Holds |
|---|---|
| `places.js` | `PLACES`: names, verses, lengths, colours |
| `scores.js` | Storage: scores, places reached, name. Checks all it reads |
| `game.js` | The rules. Only `step(ms)` moves the run on |
| `draw.js` | The picture. Only reads the state of the game |
| `ui.js`, `style.css` | Figures, cards, input, the frame loop and layout |

`state` goes `idle` → `running` ↔ `paused`, and `running` → `over`. The frame loop calls `step()` in
fixed parts of 1/120 s, so a run plays the same on any screen.

`--board` in `style.css` is the largest board, always 2:3, that leaves room for the rest. With touch, the
steering buttons are below the board, or on either side of it when the phone is held sideways.

### Storage

| Key | Holds |
|---|---|
| `abundanceofrain-scores` | Top five: `{ id, name, score, place }` |
| `abundanceofrain-reached`, `-name` | Furthest place reached, last name used |
| `roadracer-best` | The best score of Road Racer. Read, never written |

A run is written down when it is paused, when it ends and when it is named, each time in place of what
is there under its `id`. So a closed page loses nothing, and no run is in the list twice. If storage is
blocked, scores last until the page is closed.

### Tests

`play.spec.js` tests the rules, `places.spec.js` the places, `menus.spec.js` cards, scores, saves and
window sizes, and `abundance-of-rain.touch.spec.js` the phone. Except on the phone, the clock stands
still and the tests move it.

Each place has to pass two checks. One follows every spot the runner could be in, moment by moment,
for 30 seconds on four roads, and there must always be one left. In the other, a scripted runner that sees the
road 0.2 seconds late must last 16 seconds on at least five of six roads.

## Bugs fixed

- **Standing on the line between two lanes was safe for ever,** because all traffic kept to the exact
  middle of its lane.
- Traffic could shut the road: a quick car drove through a slower one, and three could come level.
- The steering key in use at the crash started the next run at once, before the score could be read.
- Switching window left the game running with its keys stuck down.
- With `A` and `←` both held, letting go of one stopped the steering.
- `Ctrl P`, `Ctrl D` and the like were taken by the game.
- A score was lost if the page was closed before the crash.
- The board had a fixed size, did not fit low windows and was blurred on fine screens.

## Assumptions

1. **The name and theme.** *Road Racer* is a plain description that other driving games also use, and
   `CLAUDE.md` asks for original names and a Christian theme when a game is reworked. The folder and the
   game browser id stay, so links still work.
2. **The rules stay:** three lanes, one knock, points for distance, and the same speeds at the start
   and at the top. The top speed used to come after about 550 points. It now comes at Jezreel, after
   5,225, to make room for twelve places. An old best score opens the places it would have come to.
3. **New rules** are only the two that fix the traffic: single file, and off the middle of the lane.
4. **The last place has no end,** because Road Racer had none, and so that good runs do not tie.
5. **A run may start at any place reached.** It starts with no points, so this gives no head start.
6. **Steering keys no longer start a game.** On the menu they choose the place.
7. **A run left from the pause card** is not asked for a name. If it is in the top five, it is kept
   under the last name used, or "Friend".
8. **The route is a guess.** The Bible gives only its two ends. The places between are all in the
   Bible, in or near the valley of Jezreel, but not on one straight road.
9. **The verses** are from the King James Version, most of them parts of a longer verse. They were
   checked by script against a digital copy.
10. **Nobody is hurt:** at a knock the run simply ends. Ahab is not in the picture.
11. **No sound,** as before. With reduced motion asked for, no rain is drawn.
