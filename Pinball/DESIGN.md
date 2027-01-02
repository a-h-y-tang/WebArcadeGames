# Pinball: design

## Concept

One pinball machine with twelve layouts. The machine (curved top, plunger lane,
two slings, two flippers) never changes. Each table adds its own bumpers, rails
and lamps. Lighting every lamp clears the table. The tables follow Psalm 148.

## Files

| File | What it holds |
|---|---|
| `tables.js` | the twelve tables, as plain data |
| `game.js` | rules and physics; never touches the page |
| `scores.js` | everything in `localStorage`, checked as it is read |
| `sound.js` | the bells, made with Web Audio |
| `draw.js` | the picture; reads a run and never changes it |
| `ui.js` | cards, header, input, main loop |

They are plain scripts sharing one global scope, loaded in that order, so the
game opens straight from the disk.

## Mechanics

The table is 400 × 620 units and the clock runs in fixed steps of 1/240 s. At
the top speed of 1400 the ball moves 6 units a step, less than its radius of 9,
so it cannot pass through a wall. `step(run)` moves the ball, resolves what it
touches and returns what happened; `ui.js` turns that into sound, banners and
saves.

- **Walls and rails** are round-ended bars. The corners at the top are true
  arcs, so the ball runs round them out of the lane. A gate then shuts behind it.
- **Flippers** take 55 ms to swing 50°. The ball is struck with the speed the
  flipper has at the point where they meet, so timing and position both matter.
  A flipper already raised only catches.
- **Bumpers and slings** throw the ball off at a slightly random angle, or it
  could settle into the same track for ever. Only the middle of a sling is live.
- **Ball saver**: a ball lost within 8 s of its launch comes back, once.
- **A ball that stays still** for 3 s with no flipper raised gets a tap.

Tuned with a simulated player in place of a person. One that swings at half the
balls that reach a flipper clears a table about half the time and seldom passes
the third; one that nearly always swings usually clears all twelve.
A table takes about half a minute.

## Controls and screens

The whole window is the flipper buttons: left of the table's middle is the left
flipper, right of it is the right one. Sideways on a phone, thumbs rest beside
the table and not over it, and the pause and sound buttons sit at the top, out
from under them. Each finger and key is tracked, and a flipper drops when the
last one holding it lets go. The canvas takes the shape of its box at the
screen's own resolution and the table is fitted inside.

Losing focus pauses. After a pause a ball in play waits 0.8 s before it moves.
Presses in the first 0.7 s after play ends are ignored, so a flipper key cannot
skip the result or type itself into the name.

## What is stored

| Key | Holds |
|---|---|
| `pinball-scores` | the top five: `{ name, score, table }` |
| `pinball-name` | the name last signed |
| `pinball-reached` | how many tables are open |
| `pinball-save` | the run in progress, with the ball in play |
| `pinball-mute` | `1` when the sound is off |

A score goes on the list the moment the run ends, under the last name used, and
signing it changes only the name. Closing the page early loses nothing. If the
browser refuses storage, all this is kept in memory until the page closes.

There is one saved run. When another tab changes it, this one goes back to the
menu, so the same run is never played on or scored twice.

## Bugs fixed

1. **The ball never reached the table.** The launch speed of 1000 was just too
   weak to reach the top wall, and nothing would have turned the ball out of its
   lane if it had. It went up, came down the same lane and was lost, every time,
   so no one could score. The top is now curved, and a test launches at every
   strength on every table.
2. A raised flipper struck again on every touch, so holding both keys played the
   game by itself. Now only a swinging flipper strikes.
3. Walls and flippers were drawn thick but were thin lines to the ball, which
   sank into them. They are now as thick as they look.
4. Any key at all started a new game, including a flipper key still held when
   the last ball was lost, so the result could vanish before it was read.
5. The 620-pixel table did not fit a laptop window, and the flippers were below
   the fold.
6. Found while building this: a ball could rally between the two slings without
   end. Their corners are now plain posts and their kick is a little random.

## Assumptions

- **The name stays.** "Pinball" is the ordinary word for the game, not a
  trademark. The tables carry the theme.
- **Still pinball.** The flippers, bumper values, three balls and single drain
  are as before. Lamps are the smallest addition that lets a table be finished,
  which levels need.
- **The old `pinball-best` is ignored.** It could only ever have been 0.
- **One list of high scores** for all tables, each score showing the table
  reached. A run may start from any open table; starting at the first is worth
  the most.
- **No tilt, multiball or pull-back plunger**, to keep the controls to two
  flippers and a launch.
- **Verses** are from the King James Version.
- The branch is `pinball-polish` because `pinball` belongs to an older,
  merged pull request.
