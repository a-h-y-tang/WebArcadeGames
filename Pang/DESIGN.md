# Thorns and Thistles: design

## Concept

Balls of thistle bounce about a field. The player walks below them and throws a cord
straight up; a thistle that is hit breaks into two of the next size, flying apart. The
rules are those the game always had. It was called Pang, which is the title of a trademarked
arcade game, so it has an original name now, a setting from Genesis 3:18, twelve fields in
place of four levels, and everything round the play.

## Files

Classic scripts, loaded in this order, so the tests reach every name.

| File | Holds |
|---|---|
| `fields.js` | The twelve fields as data: thistles, walls, daylight, verse |
| `game.js` | The rules. They work on a plain `run` object and touch neither the page nor the clock |
| `scores.js` | Everything in `localStorage`, checked on the way back in |
| `draw.js` | The picture. Reads a run, never changes one |
| `ui.js` | Figures, cards, keys, fitting the screen and the frame loop |

`step(run, input)` returns what happened (`popped`, `cut`, `stung`, `end`) and the interface
shows it.

## Mechanics

- **Field.** 640 × 480 units. The clock moves in steps of 1/120 s, whatever the screen does.
- **Thistles.** Tiers 0 to 3 with radii 10, 18, 28 and 40. Each drifts at an even speed and
  leaves the ground at a speed set by its tier, so its bounces are always the same height.
- **Cord.** Rises at 560 units a second from where it was thrown, while the hand walks on.
  It hits the lowest thistle that its line passes through.
- **Walls.** Stone stops the cord; brushwood is cut and falls. A thistle is pushed out of
  either and turned back on the side it struck.
- **Hand.** 28 × 36 units can be hurt. The headcloth cannot.
- **Sting.** Everything stops for 0.9 s so that the player sees what happened, then the
  field is laid out again as it was, with 1.2 s before the thistles move.
- **Score after a sting.** It goes back to what it was when the field began. Otherwise every
  life lost would be a chance to earn the same points twice. On the last life it stands.

**Difficulty** was measured, not guessed. `playField` in the test helpers looks up about
seven times a second, thinks a second and a half ahead and misjudges where thistles are. The
tests hold that it can clear every field with the three lives it begins with. It nearly always
clears the first field and often fails at the later ones.

## Screens

`menu`, `scores`, `playing`, `paused`, `cleared`, `over` and `won`. Every screen but
`playing` is the same card with other words, and the game behind it is `inert`. Presses are
ignored for half a second after play ends by itself, because they were meant for the game.
Leaving the window pauses.

## High scores and saving

| Key | Holds |
|---|---|
| `thornsandthistles-scores` | The top five: `{ name, score, field }` |
| `thornsandthistles-save` | `{ field, score, lives }`: the score at the start of the field, the lives now |
| `thornsandthistles-reached`, `-name` | Fields open, last name used |

A score goes on the list the moment a game ends, under the last name used. Signing it only
changes the name, so closing the page at the name box loses nothing. Between equal scores
the older stays ahead. A lost life is saved at once. A game left for a new one still counts.
If storage is blocked, things are remembered until the page is closed.

## Any screen

`fitBoard()` gives the board the largest size there is room for and backs it with the
screen's own pixels. On a phone held upright the touch buttons have a strip below it; held
sideways the board goes between them and the figures stand above the left ones. The scenery
is painted once for each size.

## Bugs fixed in this pass

1. Holding an arrow key walked at one speed and also jumped 24 units at each repeat of the key.
2. A key held while the window lost focus stayed held, and the game ran on behind other windows.
3. `Ctrl+R` reset the game instead of reloading the page, and `Ctrl+P` paused it.
4. The physics took steps as long as the frame, so bounces were higher or lower on different screens.
5. After a touch the level restarted in the same frame, with no sign of what had happened.
6. Points won before losing a life were kept, and could then be won again.
7. The cord hit a big thistle that it only passed beside, by the corner of its box.
8. Every level from the fourth on was the same but for a little speed.
9. The canvas ignored the screen's pixel ratio, so it was blurred on phones.

## Tests

`rules.spec.js` covers the rules, the fields, the balance and storage;
`thorns-and-thistles.spec.js` plays by keyboard; `thorns-and-thistles.touch.spec.js` plays on
a phone by touch alone. `autoRun` in `ui.js` lets them stop the clock and call `tick` themselves.

## Assumptions

- The folder stays `Pang/`, as it has for other renamed games. The catalogue id is new.
- The first three fields have the thistles the first three levels had. The old fourth level,
  two of the largest, was as much as an ordinary player could manage, so it is the last field,
  with walls added, and the way there is gentler. The game now ends after it.
- Daylight and the points for lives are new. Without them everyone who got as far had the
  same score, and a list of the best five would mean little.
- The `R` key is gone. It threw the game away at a touch, beside the keys that are played with.
- The hand is narrower than the old block and a little taller, to match the figure drawn.
- Folds of Gilead and Good Ground are other games. They are left alone.
- Verses are from the King James Version, checked by script against a digital copy. Some are
  part of a longer verse, and "…" shows words left out of the middle.
