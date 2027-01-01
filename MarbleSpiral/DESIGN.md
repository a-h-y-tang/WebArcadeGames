# Threefold Cord: design

## Concept

> And all the women that were wise hearted did spin with their hands.
> — Exodus 35:25

> A threefold cord is not quickly broken. — Ecclesiastes 4:12

Balls of yarn roll along a winding groove towards the tangle basket in the middle. The
player sits at the spindle in the eye of the spiral and throws yarn into the line. Three
or more alike that touch are twisted into a cord. Use all the yarn before the first ball
drops into the basket.

It was called Marble Spiral: one track that sped up without end, and one saved score. It
is now twelve works of the tabernacle, from the ten curtains to the finished tent. The
rules, points and controls it had are kept, apart from the fixes below. The folder and
the first saved key keep the old name.

## Files

| File | What it holds |
|---|---|
| `works.js` | the twelve works as data, the yarns, and `buildTrack()` |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**The track.** `buildTrack()` draws a spiral and samples it one unit apart, so a place on
it is one number, the distance from the entrance, and `pathPoint(d)` is a lookup. A work
chooses the turns, the direction, the side it enters from, how square it is and whether
its edge is scalloped.

**The line.** `line` is ordered leader first. The leader crawls at the work's speed and
each other ball is held `D` (26, one ball) behind the one ahead, or closes a gap at
`CATCH_SPEED`. Yarn still to come waits in `queue`. A line cut short hurries to where
lines begin (`OPENING`), so nobody waits for one ball to crawl in.

**Throwing.** A thrown ball joins beside the ball it touches, ahead or behind by the
side it arrived on. It pushes the yarn behind it back, never forward. Ahead of the leader
it becomes the new leader. There is a quarter of a second between throws.

**Cords and chains.** `twistAt()` clears a run of three or more that touch, for
`count × 10 × chain`. The ball behind the hole is marked `loose` with the number of its
chain. When it catches up on its own colour, and makes three, that cord counts one
higher. A ball thrown on to the front of a loose part takes the mark over.

**Gold thread.** From the fourth work some balls are wound with gold (Exodus 39:3). A
cord with gold in it counts double and the line rests for three seconds.

**The day wears on.** After two and a half minutes in one work the line quickens by one
per cent a second. Without this a careful player could go on for ever for points.

**Loaded yarn** is always a colour still in play. If its last ball goes, it is changed.

**Losing a life.** The line rolls into the basket for a moment, and the work begins again
with the score brought to it, so failing cannot be used to collect points. There are
three lives, and one more after the fourth and eighth works, up to five.

**States.** `idle`, `running`, `paused`, `cleared` (the card between works) and `over`,
with `won` for the last. The moment after a loss is `fallFor > 0` inside `running`, so it
can be paused like the rest.

## Screen

The board is 600 by 480 units. `fitBoard()` tries it as it is and turned a quarter, and
keeps the larger, so a phone held upright is filled. Only drawing and `boardPoint()` know
about the turn. The cloth and the balls are painted once for each size and then copied.

The dotted sight line (`castRay()`) uses the same contact distance as a real throw.
Every colour has its own sign, so nobody has to tell the colours apart.

## Input

A mouse aims as it moves and throws on the press. A finger aims while it is down and
throws when it lifts, since it hides what it points at. Bringing it back to the spindle
throws nothing, and a tap on the spindle swaps. The arrow keys turn slowly at first, for
small corrections.

## Saves

| Key | Value |
|---|---|
| `marble-spiral-best` | best score; the old key, so earlier bests still count |
| `marble-spiral-scores` | the top five: `[{ name, score, work }]` |
| `marble-spiral-reached` | how many works are open |
| `marble-spiral-name` | the last name used |
| `marble-spiral-pending` | the score of a game whose tab is hidden, in case it is never come back to |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used.

## Tests

`threefold-cord.spec.js` has the rules, `works.spec.js` the works, scores, saves, keys and
window sizes, and `threefold-cord.touch.spec.js` the phone. Tests turn `autoStep` off and
call `step()` themselves.

`playWork` in `helpers.js` plays a whole work as a careful person might, with slow
decisions and an aim that is a little out. Every work must be finished with most of its
seeds, so a change that makes one impossible fails. New works in `WORKS` are checked by
the same tests: on the board, clear of themselves and of the spindle.

## Bugs fixed

- Balls on either side of a gap were counted as touching, and cleared together.
- A throw that landed while a gap was closing put the chain back to one, and one that
  landed on the front of the closing part stopped the chain.
- Throwing at the front of the leader pushed the whole line back, so it could be held off
  for ever.
- The loaded yarn could be a colour no longer on the track, though it said never.
- After the visible line was cleared, the rest crept in from the entrance one by one.
- `Ctrl+S` and other browser shortcuts were taken as play.
- `Space` pressed as the game ended skipped the result.
- The game ran on behind other windows, and stopped with an error if storage is blocked.
- It could not be played by keyboard alone: nothing turned the aim.

## Assumptions

1. **The verses are real; rolling yarn, the spindle's throws and the basket are made up.**
   Verses are from the King James Version, which can be quoted freely. Some are part of a
   longer verse. Saffron is not among the tabernacle's yarns; a game needs six colours
   that can be told apart.
2. **Twelve works instead of levels without end.** An endless game cannot be finished.
3. **Three lives instead of one.** One ball in the basket used to end the whole game.
4. **A game over offers the same work again** with the score back at zero.
5. **Starting from a later work can reach the high scores.** It means fewer works to score
   in, and the table shows the work each game ended on.
6. **A game open in a hidden tab, and a second opened beside it,** can put the first one's
   halfway score in the list as well as its final one. That is better than losing it.
7. **Marble Loop and Marble Shooter are similar games here.** They are left alone.
