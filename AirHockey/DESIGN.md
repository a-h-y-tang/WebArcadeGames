# Air Hockey — Design

## Concept

You against the computer on a low-friction table, over a tournament of twelve
tables at a church hall games night. Each table has its own rival, and some have
wider or narrower goals or fixed posts. First to seven goals wins the match and
opens the next table.

## Mechanics

`update(dt)` advances the game. It cuts the time into steps of at most 1/240 s
and never looks at `state`, so tests can drive it directly. Each `step`:

1. **Mallets move** and are kept on their own half, inside the walls, clear of
   the posts and, before a serve, outside the face-off circle. Velocity comes
   from the distance actually moved. Your movement for a frame is shared evenly
   between its steps, so a slow push is not felt as one fast jab.
2. **Serve.** The puck waits on the spot for `SERVE_DELAY` (0.8 s), then goes to
   the side that conceded. You receive the first serve.
3. **Puck moves**, losing speed at `FRICTION` and capped at `MAX_PUCK_SPEED`.
4. **Walls.** Corners are rounded, because a square corner traps a puck for good.
   In a goal mouth the puck can only hit the two ends of the wall.
5. **Mallet hits** are bounces in the mallet's own frame of reference, so a swing
   adds its speed. A mallet squeezing the puck against a wall gives way; the puck
   is never pushed through.
6. **Goals**, once the puck is wholly past an end.
7. **Seven-second rule** (`HOLD_LIMIT`). A side that keeps the puck too long gives
   up the serve. It also means no puck can be stuck for ever.

## The tables

`TABLES` in `game.js` holds the rivals and the tables.

| # | Rival | What is different |
|---|---|---|
| 1 | Junior Church | slow, poor aim |
| 2 | Flower Arrangers | a little quicker |
| 3 | Bakers’ Stall | wide goals |
| 4 | Bell Ringers | two posts on the centre line |
| 5 | Choir | plays off the side walls |
| 6 | Welcome Team | narrow goals |
| 7 | Youth Group | waits far forward and swings at everything |
| 8 | Gardeners | four posts |
| 9 | Caretaker | stays close to the goal |
| 10 | Quiz Night | two posts near the walls, many cushion shots |
| 11 | Music Group | quick, wide goals |
| 12 | The Pastor | fastest, best aim, hardest shot |

Posts come in pairs that mirror each other, so neither end has an advantage.

## The computer

It looks at the puck every `react` seconds and makes a plan (`think`); between
looks it only carries the plan out (`moveCpu`). It will

- **guard**, standing between the puck and the goal, or where a shot will arrive;
- **block** a puck coming in faster than its `nerve`;
- **swing**: line up behind the puck, then drive through it at the goal or a wall;
- **recover** a puck behind it by going round on the goal side and knocking it
  outward, so that it does not score against itself.

It misjudges each shot once, by up to `miss`, rather than afresh at every look.

The difficulty was set by matches against a scripted player that sees the puck
0.2 s late and moves at 700 px/s. The computer took roughly 10% of the goals at
table 1 and 75% at table 12. A test repeats this and checks that each third of
the tournament is harder than the one before. No person has play-tested the ladder.

## Controls

Keyboard, mouse and touch are listed in the README. The mouse places the mallet
under the cursor. A finger would hide the mallet, so it moves the mallet by the
distance it slides, from wherever it is put down. The mallet chases either at up
to `POINTER_SPEED`, so it never teleports.

## Fitting the screen

`fitTable` gives the table all the room the window has and backs the canvas with
real device pixels. Drawing uses table coordinates throughout; `useTableSpace`
sets the transform. In a window under 500 px high and wider than it is tall, the
table is turned a quarter and the score moves beside it. `toScreen` and `toTable`
convert between the two, and the keys follow the screen's directions.

The still parts of the table are drawn once to a second canvas.

## Bugs found and fixed

- The table was 700 px high whatever the window, so your own goal was off the
  bottom of a 720 px screen.
- A fast mallet jumped over the puck without touching it.
- The computer could wedge the puck in a corner, partly through the wall, where it
  stayed for good.
- The computer often scored against itself.
- A movement key pressed while paused restarted the match and lost the score.
- Holding P flickered between paused and playing; Ctrl+P paused the game.
- A key still held at the final goal skipped the result.
- Keys stuck down if the window lost focus, and the match played on in a hidden tab.
- Your mallet jumped back to its start after each goal, away from the mouse.
- The mallet stopped following the mouse at the edge of the table.
- The game did not load where the browser blocks storage.

## Saved data

| Key | Value |
|---|---|
| `airhockey-wins` | matches won, as before |
| `airhockey-unlocked` | index of the furthest table reached |
| `airhockey-stars` | JSON list of the best stars for each table |

## Tests

- `airhockey.spec.js`: the original rules, updated for the serve delay and keys.
- `airhockey.ladder.spec.js`: the tables, the fixes above, the computer's
  strength, and window sizes.
- `airhockey.touch.spec.js`: play on an emulated phone, upright and sideways.

## Assumptions

- The name stays: air hockey is the name of the sport, not of an arcade title.
- A sport needs little theme, so the church hall is only in the names and a verse.
- Space or Enter starts a match. Arrow keys used to; they now choose the table.
- One player against the computer, as before. Two players on one phone would need
  the table to be shared, and is left out.
