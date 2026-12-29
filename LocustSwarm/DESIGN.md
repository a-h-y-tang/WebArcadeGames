# Locust Swarm: design

## Concept

A fixed shooter in the manner of the late 1970s, on Joel 1 and 2. The swarm comes
down a step at a time; the player holds it off from below. The verses move from
the loss of the harvest to its return.

Earlier it was one swarm repeated, a little faster each time, with one saved score.

## Files

| File | What it holds |
|---|---|
| `fields.js` | the twelve fields: name, verse, swarm, pace, colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`, and
otherwise does not touch the page.

## Mechanics

**World.** 500 by 500 units, whatever the size on the screen. Speeds are units a
millisecond.

**Ticks.** `step(ms)` moves on in ticks of at most 10 ms. A puff moves 6 units in
one, less than a locust is tall, so nothing passes through anything.

**Ranks.** `hx, hy` is a locust's place in the ranks and `x, y` where it is. They
differ only while it leaps, so the swarm keeps marching, and landing is judged by
the ranks.

**Smoke.** One puff every 340 ms and three in the air at most. A tap that comes too
soon is remembered until the pot is ready, so tapping is no better than holding.

**Husks.** Columns take turns, and every third husk comes from the column nearest
the pot, so nowhere is safe for long. There is no chance in the game: the same play
gives the same result.

**Leapers.** They turn towards the pot until `LEAP_COMMIT_Y`, then go straight, so
a late step aside works. Missed, they go out below and return from above.

**West wind.** For 1.2 s the swarm rises instead of marching, never above where it
began, husks are cleared, leapers go back to
their places, and nothing new falls or leaps. Only the first cloud in a field pays; otherwise
the best score would go to whoever left one locust and waited.

**Losing a life.** Husks are cleared and no life can be lost for 1.5 s; a landing
in that time only sends the swarm back up. The pot blinks meanwhile, or is faint
where the player has asked for less motion.

**States.** `idle`, `running`, `paused`, `cleared` (the card between fields) and
`over`, with `won` for the last field.

## Levels

New things come one at a time: brown locusts in field 4, orange in field 6. Speed,
husk rate and husk speed only rise. They were set by running `playField` in
`tests/helpers.js`, a simple player, at five reaction times from 100 to 450 ms. It
clears a field in about 10 to 50 seconds, and loses at most two lives in each of the
first six and at most five in each of the rest. No person's play was measured.

## Saved in the browser

| Key | What |
|---|---|
| `locustswarm-scores` | the top five: name, score, field |
| `locustswarm-reached` | the furthest field open |
| `locustswarm-name` | the last name signed |
| `space-invaders-best` | the best score, under the game's first key so old bests count |

If storage is refused, the page keeps them in memory until it is closed.

## Bugs fixed

- Leaving the window left keys held down and the swarm marching. It now pauses.
- On a slow frame a puff could pass right through a locust.
- `Space` still held at the end of a game started the next one at once.
- Holding Smoke on a phone puffed once only.
- One locust landing ended the game whatever lives were left.
- The verse on the page was from a modern translation; all verses are now from the KJV.

## Assumptions

- One landing costs one life, not the game: with twelve fields, losing all for one
  slip is too hard.
- Lost, a field is tried again with a score of 0. A game may start at any field
  reached, so the score list shows the field.
- A top five score that nobody signs is kept under the last name used, or "Friend".
- The smoke pot is made up for the game: farmers
  have used smoke on locusts, but Joel does not mention it.
- No sound, like the other games here.
