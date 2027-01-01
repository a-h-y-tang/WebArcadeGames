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

**Scoring.** A letter is worth 50, and 10 more for each before it in the run, up to
100. Missing one or stumbling ends the run. A road pays 100 times its number, and 250
if every letter was delivered; each life left at the very end pays 500. Every 20 units
ridden is a point, as in the first game.

**Steering by touch.** A swipe counts as soon as it has gone 24 px, not when the
finger lifts. A press that never moves is a tap, and rides to the lane under it.

## Levels

New things come with a new mount: flocks on road 4, camel trains on 7, chariots on 10.
Speed only rises and the time between rows only falls.

They were set with a simple computer player that sees only what is on the screen, acts
200 to 500 ms late and misses a third of its presses. At 200 ms it stumbled once
or twice on each of the first nine roads, and three to five times on each of the rest. **No
person's play was measured.**

## Saved in the browser

| Key | What |
|---|---|
| `roadrush-scores` | the top five: name, score, road |
| `roadrush-reached` | the furthest road open |
| `roadrush-name` | the last name signed |

If storage is refused, the page keeps them in memory until it is closed.

The first game's `roadrush-best` counted distance, so it cannot join a list of points.
It is left where it is and not shown.

## Bugs fixed

- The board was a fixed 400 by 600, too tall for a phone held sideways.
- The rider jumped from lane to lane in no time.
- Leaving the window left the traffic coming. It now pauses.
- Traffic was chosen by chance with no check that there was time to reach the gap.
- Steering keys restarted a lost game at once, so the result could go unread. Presses
  in the first half second after play stops are ignored.
- A press whose release never came would have blocked steering by touch; a pause clears it.
- A bump at the very edge of a sprite counted. The judged box is now a little smaller.

## Assumptions

- The folder and the catalogue id stay `RoadRush` and `road-rush`, so links go on
  working.
- The route is made up. The Bible names only its ends, "from India unto Ethiopia", and
  the places along it are from other passages. The game starts from Shushan, where the
  decree was given, so India is not on the way.
- The baskets are made up too: they let a letter be delivered without riding at anyone.
- Lost, a road is tried again with a score of 0. A game may start at any road reached,
  so the score list shows the road.
- A top five score that nobody signs is kept under the last name used, or "Friend".
- A held key moves one lane, not several.
- No sound, like the other games here.
