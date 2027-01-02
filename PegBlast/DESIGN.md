# Peg Blast: design

## Concept

One decision a turn: *where to aim*. Gravity and bounces do the rest. The name and the rules
are those the game has always had. New are the setting (a blast of the ram's horn, at twelve
times the trumpet sounds in the Bible), nine more boards, an end to the run, and everything
around the play.

Its neighbour [Peg Pop](../PegPop/) is played with the same hands. What sets Peg Blast
apart is that struck pegs stay until the shot ends, and that points multiply as the gold goes.

## Files

| File | Holds |
|---|---|
| `game.js` | The rules. They work on a plain `run` object and touch neither the page nor the clock |
| `calls.js` | The twelve calls: name, verse, sky, and pegs built from rows, lines and rings |
| `scores.js` | Everything in `localStorage`, checked on the way back in |
| `sound.js` | The horn, the bells and the fanfare, made with Web Audio; no sound files |
| `draw.js` | The picture. Reads a run, never changes one |
| `ui.js` | Header, cards, input and the frame loop |

`step(run)` returns `null` or what happened (`hits`, `shot`, `end`), and the interface shows
it. The rules never call the interface, so the tests can play whole games without drawing one.

## Mechanics

- **World.** 640 × 720 units; ball radius 8, peg radius 10; horn at (320, 48).
- **Clock.** Fixed steps of 1/240 s, so a shot depends on its aim and never on the frame
  rate. Nothing is left to chance.
- **Forces.** Launch 340 units/s, gravity 760 units/s², at most 1150 units/s. The ball keeps
  72% of its speed into a peg and 85% off a wall. The floor is open. A peg struck dead centre
  sends the ball a little to one side (`GLANCE`).
- **Aim.** Up to 75° either side of straight down. `aimAt` finds, by halving, the angle whose
  curve passes through the point aimed at. The dotted guide is the beginning of that curve.
- **Bucket.** 96 wide, 150 units/s and 10 more at each call. It catches through its mouth only.
- **Pegs.** A struck peg is lit and scores once. Lit pegs are cleared when the shot ends, or
  sooner if the ball has not moved 24 units in 1.2 s, so it cannot get stuck on them. A shot
  is cut off after 20 seconds whatever happens.
- **Points.** The multiplier goes by the gold rung at this call, the peg just struck included.
- **End of a shot.** No gold left answers the call, even with the last ball; else no balls
  left ends the run.
- **Gold.** Twelve on every board, placed by a shuffle from the call's `seed`. Only pegs a
  straight shot can touch (`inReach`) may be gold.

**Difficulty** was measured, not guessed. A simulated player who picks the best of four
random aims answers the first four calls about 70% of the time and the later ones mostly 55
to 70%; the tenth is easier, a rest before the end. The seeds were chosen for that. The suite
checks that a careful player can answer every call, and that firing at random seldom does.

## Controls

See the table in [README.md](README.md). A finger or the mouse button fires when it is
lifted, so a shot can be corrected before it is let go.

## Screens

`menu`, `scores`, `playing`, `paused`, `cleared`, `over` and `won`. Every screen but
`playing` is the same card with different words, and the game behind it is `inert`. After play
ends by itself, presses are ignored for half a second, because the player has not yet seen
the card.

## Storage

| Key | Holds |
|---|---|
| `peg-blast-scores` | Top five: `{ name, score, call }` |
| `peg-blast-save` | The run in progress, with any ball in flight |
| `peg-blast-reached`, `-name`, `-sound` | Calls open, last name used, sound on or off |
| `peg-blast-best` | The single best score of the old version, read but no longer written |

When a run ends its score is stored **at once**, under the last name used; signing it only
changes the name, so closing the tab at the name box loses nothing. Among equal scores the
older stays ahead. The run is saved at every shot and every hit, so reloading never wins a
ball back. Starting a new game puts the old run's score on the list, if it earns a place.
Anything stored that breaks the rules is ignored, and if storage is refused the game
remembers things until the page is closed.

## Any screen

`fitCanvas()` matches the canvas to its box and the screen's pixels, and fits the whole board
inside; the country beyond it fills the rest, and a finger may aim from there too. On a phone
held sideways the header stands beside the board, which then has the full height. Gold pegs
carry a bell, so nothing is told by colour alone. With reduced motion asked for, the rings and
waves stay still.

## Bugs fixed in this pass

1. **Some boards could come down to a peg no shot could ring.** Gold (then orange) pegs could
   fall in the top corners, outside the arc of the horn. Levels 1, 3 and 4 had them, so the
   very first board could be cleared only by a lucky bounce off a neighbour.
2. The horn pointed straight at the mouse although the ball falls in a curve, so shots at far
   pegs landed short. The guide was straight as well.
3. The button said "Start Game" on the pause and level clear cards.
4. The best score was lost if the page was closed before the run ended.
5. Holding Space fired ball after ball and skipped past the cards.
6. The bucket caught balls that came in through its side.
7. A ball could sit on lit pegs for up to 20 seconds.
8. A shot straight down, which is how the horn starts, could hop on one peg for over ten
   seconds.
9. A key held while the window lost focus went on turning the horn, and looking away did not
   pause.
10. Ctrl or Cmd with A, D or P played the game and blocked the browser's shortcut.
11. The canvas was a fixed 640 × 720: cut off in low windows, and blurred on phones.

## Tests

`rules.spec.js` covers the rules, the boards and storage; `peg-blast.spec.js` plays by
keyboard and mouse; `peg-blast.touch.spec.js` plays on a phone by touch alone. `autoRun` in
`ui.js` lets them stop the clock and call `tick()` themselves.

## Assumptions

- "Peg Blast" is not a trademark we know of, so the name, folder and catalogue id stay. The
  blue and orange pegs, and the notes that named the commercial game they came from, did not:
  the pegs are now silver and gold.
- The old game went round three boards for ever. A run now ends at the twelfth call, because
  a high score needs an end. Two of the old boards are the Jubilee and Berachah; the diamond
  made way for Sinai.
- Points mean what they did, so an old best still counts as Best. It has no name, so it is
  not in the top five.
- A run started from a later call starts at 0 points.
- Sound is on at first, as the game is about trumpets, and never plays before a press.
- The name box starts with the last name used; left empty, the score goes to "Trumpeter".
- Verses are from the King James Version, some shortened at the start or the end. They were
  checked by script against a digital copy.
