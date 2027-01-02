# Peg Pop: design

## Concept

One decision a turn: *where to aim*. Gravity and bounces do the rest. Brass pegs
must go; wooden ones are there to steer by. The name and the rules are those the
game has always had. What is new is the setting (gathering the brass pins of the
tabernacle court at each camp of the wilderness journey), seven more boards, and
everything around the play.

## Files

| File | Holds |
|---|---|
| `camps.js` | The twelve camps: name, verse, sky, and pegs built from rows, lines and rings |
| `game.js` | The rules. They work on a plain `run` object and touch neither the page nor the clock |
| `scores.js` | Everything in `localStorage`, checked on the way back in |
| `draw.js` | The picture. Reads a run, never changes one |
| `ui.js` | Header, cards, input and the frame loop |

`step(run)` returns `null` or what happened (`hits`, `shot`, `end`), and the
interface shows it. The rules never call the interface, so the tests can play
whole games without drawing one.

## Mechanics

- **World.** 480 × 640 units; ball radius 6, peg radius 9; launcher at (240, 40).
- **Clock.** Fixed steps of 1/120 s, so a shot depends on its aim and never on
  the frame rate. There is no randomness anywhere.
- **Forces.** Launch 230 units/s, gravity 520 units/s². A bounce keeps 72% of the
  speed off a peg and 85% off a wall. The floor is open.
- **Aim.** Up to 1.2 radians either side of straight down. `aimAt` finds, by
  halving, the angle whose curve passes through the point aimed at. The dotted
  guide is the beginning of that same curve.
- **Basket.** 70 wide, 110 units/s and 6 more at each camp. A caught ball comes back.
- **End of a shot.** No brass left clears the camp, even with the last ball; else
  no balls left ends the run. A shot is cut off after 20 seconds.
- **Boards.** Every board is fixed. `pattern` makes the middle peg blue and every
  n-th brass; `placed` says exactly which are brass, where the picture needs it.

**Difficulty** was measured, not guessed. A player who tries 61 aims a shot and
takes the best clears every camp with balls to spare, and the suite checks that
this stays so. Shots fired at random fail at most camps.

## Screens

`menu`, `scores`, `playing`, `paused`, `cleared`, `over` and `won`. Every screen
but `playing` is the same card with different words, and the game behind it is
`inert`. After play ends by itself, presses are ignored for half a second,
because the player has not yet seen the card.

## High scores and saving

The top five `{ name, score, camp }` live under `pegpop-scores`. When a run ends
its score is stored **at once**, under the last name used; signing it only
changes the name. Closing the tab while the name box is open loses nothing.
Among equal scores the older stays ahead.

The run is saved (`pegpop-save`) at every shot and every hit, with the ball in
flight and the basket, so it comes back exactly as it was and reloading never
wins a ball back. Starting a new game instead puts the old run's score on the
list, if it earns a place. A saved run that breaks the rules is ignored.

## Any screen

`fitCanvas()` matches the canvas to its box and the screen's pixels, and fits the
whole board inside; the country beyond it fills the rest, and a finger may aim
from there too. On a phone held sideways the header stands beside the board, which
then has the full height. Nothing is told by colour alone: brass pegs have a ring
and the blue peg a plus.

## Bugs fixed in this pass

1. The launcher pointed straight at the mouse although the ball falls in a curve,
   so shots at far pegs always landed short. The guide was straight as well.
2. Holding Space fired ball after ball and skipped past the cards.
3. Holding an arrow key turned the launcher at two speeds at once, because key
   repeats added to the sweep, and the smallest turn was too coarse to aim with.
4. A key held while the window lost focus went on turning the launcher.
5. Switching tab or window did not pause.
6. Refreshing the page lost the run and its score.
7. Ctrl or Cmd with A or D turned the launcher and blocked the browser's shortcut.
8. The canvas ignored the screen's pixel ratio, so it was blurred on phones.

## Tests

`rules.spec.js` covers the rules, the boards and storage; `peg-pop.spec.js` plays
by keyboard and mouse; `peg-pop.touch.spec.js` plays on a phone by touch alone.
`autoRun` in `ui.js` lets them stop the clock and call `tick()` themselves.

## Assumptions

- "Peg Pop" is not a trademark we know of, so the name, folder and catalogue id
  stay. The orange, blue and green pegs looked much like those of a well-known
  commercial peg game, so they became brass, wood and blue.
- "Balls", "pegs" and the points mean what they did, so an old best
  (`pegpop-best`) still counts as Best. It has no name, so it is not in the top five.
- A run started from a later camp starts at 0 points, so it cannot beat a full
  journey of the same quality.
- The five old boards are Rameses, Marah, Sin, Rephidim and Kadesh. Marah has fewer
  brass pegs than before and Rephidim a few more, to suit their new places;
  Kadesh is a fuller cluster.
- The brass serpent is set at Punon. Scripture places it between mount Hor and
  Oboth (Numbers 21:4-10), and Punon is one of the two camps between them
  (Numbers 33:41-43).
- Verses are from the King James Version, some shortened at the start or the end.
