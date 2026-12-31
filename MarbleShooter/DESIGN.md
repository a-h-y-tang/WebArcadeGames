# Marble Shooter: design

## Concept

A line of marbles rolls along a groove towards a pit. The player stands in the middle and
fires marbles into it; three or more alike pop. The name and the rules are those the game
has always had. New are the setting (the marble David laid up for the temple, 1 Chronicles
29:2), twelve stages in place of one track that sped up without end, and everything round
the play.

## Files

Classic scripts, loaded in this order, so the tests reach every name.

| File | Holds |
|---|---|
| `stages.js` | The twelve stages as data, and `buildTrack()` |
| `game.js` | The rules. They work on a plain `run` object and touch neither the page nor the clock |
| `scores.js` | Everything in `localStorage`, checked on the way back in |
| `draw.js` | The picture. Reads a run, never changes one |
| `ui.js` | Header, cards, input and the frame loop |

`step(run)` returns what happened (`landed`, `pops`, `end`) and the interface shows it.

## Mechanics

- **Board.** 640 × 560 units, the shooter in the middle. The clock moves in steps of 1/120 s.
- **Track.** A spiral with a number of turns, a direction, a squareness and, if wanted, a
  waving edge, stretched to fill the board. It is kept as points one unit apart, so a place
  on it is just a distance.
- **Line.** `line` is ordered front first, and marble `i` belongs at `head - i × 28`.
  Landing or popping changes where marbles belong at once; the marbles then roll there.
- **Landing.** A shot joins ahead of or behind the marble it touches, by the side it came
  from. Those ahead move on one place.
- **Popping.** `popAt` clears a run of three or more. If the front goes, `head` moves back
  to the new first marble, so that ground is won. The marble behind a gap carries a `link`,
  the number of the next pop in the chain. If the end of the line went, the next to come does. When the gap has closed and the ends match, that
  pop is tried.
- **Coming in.** Marbles still to come wait in `queue`. The line hurries over the first fifth
  of the track, so nobody waits for it.
- **In hand.** New marbles are of colours on the track. When no more are to come, one in hand
  whose colour has gone is changed.
- **End.** The first marble in the pit ends the game; no marbles left clears the stage.

**Difficulty** was measured, not guessed. `playStage` in the test helpers plays as a careful
person might: one decision at a time, the middle of the widest gap, an aim a little out. It
clears every stage when it fires every 0.8 seconds. At 1.2 seconds it still clears most
games, but only a little over half at stage 12. Firing without looking loses.

## Screens

`menu`, `scores`, `playing`, `paused`, `cleared`, `over` and `won`. Every screen but
`playing` is the same card with other words, and the game behind it is `inert`. Presses are
ignored for half a second after play ends by itself, because they were meant for the game.

## High scores and saving

| Key | Holds |
|---|---|
| `marbleshooter-scores` | The top five: `{ name, score, stage }` |
| `marbleshooter-save` | The run in hand, exactly as it stands |
| `marbleshooter-reached`, `-name` | Stages open, last name used |
| `marbleshooter-best` | The best score from before there was a list; still shown as Best |

A score goes on the list the moment a game ends, under the last name used. Signing it only
changes the name, so closing the page at the name box loses nothing. Between equal scores
the older stays ahead. The run is saved at every shot, landing and pause. A save that breaks
the rules is ignored. If storage is blocked, things are remembered until the page is closed.

## Any screen

`fitCanvas()` matches the canvas to its box and the screen's pixels. It tries the board as it
is and turned a quarter and keeps the larger. The paving fills the rest, and a finger may aim
from there too. Only `place`, `toBoard` and `useBoard` know about the turn. Marbles are
painted once for each size and always drawn upright. On a phone held sideways the header
stands beside the board.

## Bugs fixed in this pass

1. When the end of the line popped, new marbles appeared out of nowhere half way along the track.
2. Gaps closed, and whole chains popped, within a single frame, so nobody could see what had happened.
3. The marbles in hand could be of a colour gone from the track, though the README said never.
4. Holding Space sprayed marbles, and Space pressed as the game ended skipped the result.
5. An arrow key turned the shooter in steps too coarse to aim with, and at two speeds at once
   when held. If the window lost focus it went on turning.
6. `Ctrl+S` and `Ctrl+P` were taken as play.
7. The game ran on behind other windows, and refreshing the page lost it.
8. The next stage began without a pause, in the same frame.
9. The canvas ignored the screen's pixel ratio, so it was blurred on phones, and colour alone
   told the marbles apart.

## Tests

`rules.spec.js` covers the rules, the tracks, the balance and storage; `marble-shooter.spec.js`
plays by mouse and keyboard; `marble-shooter.touch.spec.js` plays on a phone by touch alone.
`autoRun` in `ui.js` lets them stop the clock and call `step` or `tick` themselves.

## Assumptions

- "Marble Shooter" only describes the game and is no trademark we know of, so the name, folder
  and catalogue id stay. The README compared it to a trademarked game; it no longer does.
- One marble in the pit still ends the game, as it always did. **Try again** starts the same
  stage with the score at zero, so a long game is not needed to see the later stages.
- Twelve stages in place of levels without end. By the old sums level 12 had as many marbles as
  its track had room for. Marbles and speed now grow more slowly, and the tracks get longer.
- Stage 1 has the marbles, speed and colours it had; its track is slightly wider, to fill the board.
- A shot that misses still costs nothing, and there is still no limit on how fast one may fire.
- Marble Loop and Marble Spiral are similar games here. They are left alone.
- Verses are from the King James Version, checked by script against a digital copy. Some are
  part of a longer verse, and "…" shows words left out of the middle.
- The branch is `marble-shooter-polish`, because `marble-shooter` still exists from when the
  game was first built.
