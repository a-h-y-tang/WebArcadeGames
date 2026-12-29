# Riders in Haste: design

## Concept

A lane dodger on Esther 8. The king's posts ride out from Shushan with sealed
letters, and the player rides one of them: past what is on the road, and over the
baskets where each province waits for its letter.

Two things in the chapter shaped the game. Verse 10 names the mounts, "horseback,
and riders on mules, camels, and young dromedaries", so there are four, three roads
each. Verse 9 counts "an hundred twenty and seven provinces", so the twelve roads
hold 127 letters.

It was Road Rush: one endless road, one life, one saved number.

## Files

| File | What it holds |
|---|---|
| `roads.js` | the twelve roads, what travels on them, and `buildRoad(n)` |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`, and
otherwise does not touch the page.

## Mechanics

**World.** 400 by 600 units, whatever the size on the screen, with four lanes. The
rider stays at one height and the road comes down.

**Everything is placed by distance.** A thing has `at`, the distance ridden when it
reaches the rider, and `rate`, how fast it nears compared with the road: 1 for what
stands still, less for what goes the same way, more for what comes against you. So
where everything is depends only on `dist`, and the speed of the road can change
without changing whether the road can be ridden.

**Building a road.** `buildRoad(n)` first walks a way through: a lane for each row
of traffic, at most two lanes from the last, with time to change over. Only then does
it block other lanes, and it puts the letters on the way. So every road can be ridden
with no stumble and every letter delivered. The random numbers are seeded by the road,
so a road is the same each time and can be learnt.

**Changing lanes.** A press moves `player.lane` at once and `player.x` slides after
it. Bumping is judged by where the rider is seen, a little smaller than drawn.

**Stumbling.** A bump costs a life and the run of letters, and nothing can be bumped
for 1.6 s. The rider blinks, or is faint where the player has asked for less motion.

**States.** `idle`, `running`, `paused`, `cleared` (the card between roads) and
`over`, with `won` for the last road.

## Saved in the browser

| Key | What |
|---|---|
| `roadrush-scores` | the top five: name, score, road |
| `roadrush-reached` | the furthest road open |
| `roadrush-name` | the last name signed |

If storage is refused, the page keeps them in memory until it is closed.
