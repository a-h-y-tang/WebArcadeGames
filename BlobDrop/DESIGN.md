# Dew of Hermon: design

## Concept

A falling-pair puzzle: join four alike, and let what falls join up again. Psalm
133 likens brethren dwelling together in unity to the dew of Hermon, which suits
a game about drops that run together.

It was Blob Drop: one endless board at one speed, with one saved score. The board
(6 by 12), the four colours, the groups of four, the speed at the start and the
points for a chain are unchanged.

## Files

| File | What it holds |
|---|---|
| `places.js` | the twelve places: goal, pace, dry ground, colours, verse |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(seconds)` and all state |
| `draw.js` | the picture and the effects; never changes the rules' state |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.

## Mechanics

**Grid.** `grid[row][col]`, row 0 at the top: 0 empty, 1 to 4 a drop, 5 dry ground.

**The pair.** It turns about its first drop. With no room to turn, a standing pair
steps aside and a lying one steps up or down; failing that, the two drops change
places, so a pair can always be turned over, even in a slot one column wide.

**Landing.** The pair lands when either drop touches; the other then falls on by
itself. `landingCells()` works that out for the outlines.

**Phases.** `falling`, then `settling` (everything loose falls a row at a time) and
`gathering` (the group glows) by turns until nothing joins. Then the place is
cleared if the goal is met, or the next pair comes in. A chain under way is always
played out first.

**Dry ground.** It never joins and falls like a drop. Gathering a drop beside it
removes it. It scores, but does not count towards the goal.

**Score.** A chain is worth all its cells × 10 × its length. Points are added at
each step, so a later step also raises the worth of those before it.

**Clock.** `step()` takes seconds, so the pace is the same on every screen. A frame
counts for 0.05 s at most.

**Controls.** As in the README. Held keys repeat after 0.18 s, then every 0.05 s,
on the game's clock and not the keyboard's. Space never repeats. Dragging follows
the finger a column at a time, and a drag ends with the pair it began on. One begun
between two pairs takes up the next.

**States.** `idle`, `playing`, `paused`, `cleared`, `lost` (a life, not the run),
`over` and `won`.

## Levels

| | Place | To gather | Seconds a row | Dry ground |
|---|---|---|---|---|
| 1 | Mount Hermon | 24 | 0.65 | |
| 2 | Dan | 28 | 0.60 | |
| 3 | Hazor | 32 | 0.55 | |
| 4 | The Lake of Gennesaret | 34 | 0.51 | 2 |
| 5 | Mount Tabor | 36 | 0.47 | 4 |
| 6 | Ophrah | 38 | 0.43 | 4 |
| 7 | Jezreel | 40 | 0.40 | 5 |
| 8 | Mount Gilboa | 40 | 0.37 | 12 |
| 9 | Shechem | 42 | 0.34 | 6 |
| 10 | Shiloh | 44 | 0.31 | 10 |
| 11 | Beth-el | 46 | 0.28 | 11 |
| 12 | Mount Zion | 48 | 0.25 | 14 |

A simple player in `tests/places.spec.js`, which looks one pair ahead and has all
the time it wants, must clear each place in at least four games of five. That
shows the boards are fair. The pace has not been measured with people.

## Saved in the browser

| Key | What |
|---|---|
| `dewofhermon-scores` | the top five: name, score, place |
| `dewofhermon-reached` | the furthest place open |
| `dewofhermon-name` | the last name signed |
| `blob-drop-best` | the best score, under the game's first key so old bests count |

If storage is refused, the page keeps them in memory until it is closed.

## Bugs fixed

- A chain was worked out in an instant, so nobody could see one happen.
- The outline kept the pair's shape, and showed a drop hanging in the air where in
  fact it would fall further.
- Holding Space slammed down pair after pair.
- Back from another tab, the game caught up on all the time away at once and
  could fill the board. It now pauses.
- A pair in a slot one column wide, or lying on the floor, would not turn.
- The colours could be told apart only by colour.
- A run given up with R or by closing the page lost its score.

## Assumptions

- Twelve places replace the endless board, so that a run has an end to reach.
- A lost place starts again with the score kept. Throwing lives away does not pay:
  each is worth 1000 at the end, more than a place usually gives.
- R restarts from the place where the run began, not from the first.
- A top five score that nobody signs is kept under the last name used, or "Friend".
- The folder and the catalogue id stay `BlobDrop` and `blob-drop`, so links still work.
- The places run roughly north to south. Where Ophrah was is not known for certain.
- The colours and signs stand for nothing in Scripture.
- No sound, like most games here.
