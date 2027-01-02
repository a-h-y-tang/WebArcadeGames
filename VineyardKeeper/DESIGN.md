# Vineyard Keeper: design

## Concept

A shooter in the manner of the early 1980s: a segmented caterpillar comes down
through a field of obstacles and splits where it is hit. The field is a vineyard, so
the obstacles are the crop, and worth keeping.

Earlier it was one random field repeated, with one saved score.

## Files

| File | What it holds |
|---|---|
| `fields.js` | the twelve vineyards: name, verse, planting, pace, visitors |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`, and
otherwise does not touch the page.

## Mechanics

**World.** 25 by 30 cells, whatever the size on the screen. The keeper has the
bottom six rows.

**Ticks.** `step(ms)` moves on in ticks of at most 10 ms. A pebble goes half a cell
in one, so nothing passes through anything.

**Cells and glides.** The keeper and the segments are each in one cell, and are drawn
gliding there from the last (`px, py`). Hits are judged by where things are drawn, so
what you see is what counts.

**Caterpillars.** A train is a list of segments, head first. The head decides and
each of the others takes the place of the one before. Every segment keeps its own
direction, so whichever is left in front can lead. After a hit, the cluster left
behind is in the way of the back half, which turns down at once.

**Ways down.** A wall or a cluster turns the head down a row; it eats what it comes
down on. From the last row it goes up again, no higher than the keeper's band. A
spoiled cluster sets `rush`: straight down until the band.

**Pebbles.** One at a time, and at least 200 ms between them. Without the wait, a
keeper parked in a corner with Space held could win the whole game. A tap while it is in the air is remembered, so tapping is
as good as holding.

**The keeper.** The first cell of a press takes 110 ms and the next 50, so a tap is one
cell and a hold is quick. A tap shorter than a frame still counts.

**Visitors.** At most four grasshoppers and two snails in a vineyard; otherwise the
best score would go to whoever left one segment and waited. A grasshopper comes from
the side the keeper is not on. A snail takes the row with the most good clusters.
There is no chance in the game: the same play gives the same result.

**Losing a life.** What is left joins into one caterpillar above the top row, and no
life can be lost for 1.5 s. The keeper blinks meanwhile, or is faint where the
player has asked for less motion.

**Fingers.** The first finger on the vineyard leads; when it is lifted, the next takes
over. The keeper stays two cells above it, and less near the bottom, so that the last
row can be reached.

**Fitting the screen.** The touch buttons get a strip below the board or a column at
each side, whichever leaves the bigger board.

**States.** `idle`, `running`, `paused`, `cleared` (the card between vineyards) and
`over`, with `won` for the last vineyard.

## Levels

New things come one at a time: grasshoppers in vineyard 3, snails in 6, a second
caterpillar in 9. Pace and length only rise. They were set by running `playField` in
`tests/helpers.js`, a simple player, at four reaction times from 100 to 400 ms. It
clears a vineyard in about 10 seconds to two minutes, and loses no life in the first
five, at most two in 6 to 11, and up to six in the last. One that stands still with the
flick held does not finish the game. No person's play was measured.

## Saved in the browser

| Key | What |
|---|---|
| `vineyardkeeper-scores` | the top five: name, score, vineyard |
| `vineyardkeeper-reached` | the furthest vineyard open |
| `vineyardkeeper-name` | the last name signed |
| `centipede-best` | the best score, under the game's first key so old bests count |

If storage is refused, the page keeps them in memory until it is closed.

## Bugs fixed

- A pebble jumped over the cell right above the keeper, so nothing there could be hit.
- The keeper could walk through a caterpillar unhurt: they were only checked when it moved.
- Caterpillars got no faster after the second wave, though the game said they did.
- One that reached the bottom row stayed in it for good.
- Losing a life brought every segment back.
- The game ran slower on some screens than others, as its clock was rounded to whole frames.
- Holding a key moved the keeper at the keyboard's repeat rate, after a wait.
- Leaving the window left the game running. It now pauses.
- The board was a fixed 600 pixels high and was cut off in a short window.
- The verse on the page was from a modern translation; all verses are now from the KJV.

## Assumptions

- The keeper can walk through clusters, as before, so nobody is boxed in.
- Bringing a cluster down still pays a point, as before, but less than leaving it.
- Lost, a vineyard is tried again with a score of 0. A game may start at any vineyard
  reached, so the score list shows the vineyard.
- A top five score that nobody signs is kept under the last name used, or "Friend".
- The names of the vineyards are the game's own, from the verses with them.
- A phone may close a page it has put in the background without a word. The best score
  is safe by then, but a game not finished is not in the top five.
- No sound, like the other games here.
