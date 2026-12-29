# Gleaning Fields: design

## Concept

A maze chase on Ruth 2. Ruth gathers barley behind the reapers in the field of Boaz
while little foxes (Song of Songs 2:15) try to catch her. A lamp sends them running.

It was one maze, repeated faster and faster, with one saved score. It is now twelve
fields that follow the chapter, each with its own maze, and it has an end.

## Mechanics

**Mazes.** 19 × 21 tiles, written out in `fields.js`. All are closed in, in one
piece, and without dead ends, so there is always a way on.

| Tile | |
|---|---|
| `#` | hedge |
| `.` | barley |
| `o` | lamp |
| `h` | barley, and where handfuls fall |
| `w` | water jar |
| `P` | where Ruth starts |
| `D` `-` | the foxes' den and its mouth, which only foxes use |
| space | bare ground; at the edge, a gap that leads to the other side |

**Moving.** Everyone goes from the middle of one tile to the middle of the next:
`col, row` is the last tile reached, `dir` the way out of it and `t` how far, from 0
to 1. Ruth takes a turn as soon as there is an opening, and can turn back anywhere.
`step(dt)` works in slices of 1/120 s, so the frame rate makes no difference.

**Foxes** leave the den one by one. At each tile they take the way that leads
straightest to their quarry and never turn back.

| Kind | Quarry |
|---|---|
| Tracker (orange) | Ruth |
| Cutter-off (dark red) | four tiles ahead of her |
| Shy (sand) | Ruth, until within six tiles; then its corner |
| Wanderer (brown) | none: any way at random |

Now and then all go to their corners for a few seconds, which gives her a rest.

**Lamps** frighten every fox that is out or in the den: they turn round, slow down
and run from her. Touched, a fox runs home, for 200, 400, 800 and 1600 points under
one lamp, and comes out unafraid.

**Handfuls of purpose** (Ruth 2:16) are let fall when a third and two thirds of the
grain is in, for nine seconds.

**Water jars** (Ruth 2:9) make her a third quicker for five seconds.

**Points.** Grain 10, lamp or jar 50, handful 100 × the field's number, 1000 for
each life left at the end. One more life at 10,000.

**States.** `idle`, `running`, `paused`, `cleared` (the card between fields), `over`
and `won`. While `hold` counts down nobody moves: before a start, and when caught.

## Controls

See the [README](README.md). Play can stop between a press and its landing, so menus
ignore presses for the first half second.

## Code layout

| File | Contents |
|---|---|
| `fields.js` | the twelve fields: maze, verse, difficulty, colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: all state, and `step()` |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, input, fitting the screen, the frame loop |

They are classic scripts sharing one scope, in that order, so that the tests can
reach every name. `game.js` calls `showScreen`, `hideOverlay` and `updateHud`.

Hedges and ground are drawn once for each field and size, then copied every frame.

## Saves

| Key | Value |
|---|---|
| `pacman-best` | best score, from the game's first version |
| `gleaningfields-scores` | the top five: `[{ name, score, field }]` |
| `gleaningfields-reached` | how many fields are open |
| `gleaningfields-name` | the last name signed |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used.

## Tests

`gleaning-fields.spec.js` has the original rules, `fields.spec.js` everything new,
and `gleaning-fields.touch.spec.js` the phone. Tests turn `autoStep` off and call
`step()` themselves. `playField` in `helpers.js` plays as a careful person might, and
must clear every field, so a change that makes one unfair fails.
