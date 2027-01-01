# Shield of Faith: design

## Concept

"Above all, taking the shield of faith, wherewith ye shall be able to quench all the fiery
darts of the wicked" (Ephesians 6:16). Fiery darts fall on six villages. From a watchtower
between them the player sends rays of light up into the sky, and where each one arrives a
shield opens for a moment and quenches every dart it touches. A village that is struck goes
dark. When the last one has, the game is over.

The rules are those the game always had. This pass gives it an end to reach (twelve places
instead of the same hillside for ever), a named top five, and a field that fits any screen.

## Files

Classic scripts, loaded in this order, so the tests reach every name.

| File | Holds |
|---|---|
| `places.js` | The twelve places as data: a name, a verse, the colours of the scene |
| `game.js` | The rules. They work on a plain `run` object and touch neither the page nor the clock |
| `scores.js` | Everything in `localStorage`, checked on the way back in |
| `draw.js` | The picture. Reads a run, never changes one |
| `ui.js` | Figures, cards, mouse, touch, keys, fitting the screen and the frame loop |

`step(run)` returns what happened (`quenched`, `opened`, `struck`, `end`, ...) and the
interface shows it.

## Mechanics

The field is 600 × 500 units, whatever size it is drawn, and the clock moves in steps of
1/120 s, whatever the screen does.

- **Rays.** 25 for each place. A ray flies from the tower at 550 units a second and opens a
  shield where it was sent. A point on the hillside is brought up into the sky.
- **Shields.** They grow to a radius of 42 and shrink again, in 14/15 s. The head of a dart
  inside one is quenched.
- **Darts.** Each comes from anywhere along the top, in a straight line to a village that is
  lit at that moment.
- **Villages.** A dart that arrives makes its village dark. A shield that reaches the dart
  on the same step wins.
- **End of a place.** When the last dart is gone and the last shield has faded. From the
  last dart on no ray can be raised, so none is wasted.
- **Relighting.** After the third, sixth and ninth place one dark village is lit again.

| By place, `n` from 0 | |
|---|---|
| Darts | 8, 11, 13, 15, 17, 18, 19, 20, 21, 22, 23, 24 |
| Speed of a dart | `55 × (1 + 0.1n)` |
| Seconds between darts | 0.6 to 1.5, times `1 - 0.045n` |

| Points | |
|---|---|
| Dart quenched | 25 |
| Village lit at the end of a place | 100 |
| Ray kept back at the end of a place | 5 |

**Difficulty** was measured, not guessed. `playPlace` in the test helpers sends one shield to
one dart, about twice a second, some way off the mark. Starting each place with six
villages it keeps all six in the first and at least three, on average, in every other. It
finishes a whole journey about four times in ten. Someone quicker finishes nearly always,
someone slower often comes as far as the tenth or eleventh place.

## Controls

Mouse: click. Touch: tap, with as many fingers as you like. Keys: arrows or `W` `A` `S` `D`
move the aim, `Space` raises a shield, `P` or `Esc` pauses. The ring round the aim is as
large as the shield will be; for a finger it is left out.

## Screens

`menu`, `scores`, `playing`, `paused`, `cleared`, `over` and `won`. Every screen but
`playing` is the same card with other words, and the game behind it is `inert`. Presses are
ignored for half a second after play ends by itself, because they were meant for the game.
Leaving the window pauses.

## High scores and saving

| Key | Holds |
|---|---|
| `shieldoffaith-scores` | The top five: `{ name, score, place }` |
| `shieldoffaith-save` | `{ place, score, lit }`: the score as at the start of the place, the villages of now |
| `shieldoffaith-reached`, `-name` | Places open, last name used |

A score goes on the list the moment a game ends, under the last name used. Signing it only
changes the name, so closing the page at the name box loses nothing. Between equal scores
the older stays ahead. A village lost is saved at once. A game left for a new one still
counts. If storage is blocked, things are remembered until the page is closed.

## Any screen

`fitBoard()` gives the field the largest size there is room for and backs it with the
screen's own pixels. In a short, wide window the figures stand beside the field instead of
above it. There are no touch buttons to make room for: the sky is the button.

## Bugs fixed in this pass

1. After starting with a click, `Space` or `Enter` in the middle of play pressed the hidden
   start button and began the game again, and everything was lost.
2. A ray still on its way when a wave ended flew on into the next one and was spent for nothing.
3. The right and middle mouse buttons raised shields too.
4. The game ran on behind other windows.
5. `Ctrl+P` paused the game instead of printing, and holding `P` flickered.
6. A click below the hilltop spent a ray under the ground.
7. This document promised points for rays kept back, but there were none.
8. The game could not be played without a mouse or a finger.
9. The picture was a fixed 600 × 500 pixels: blurred on phones and small on a large screen.

## Tests

`rules.spec.js` covers the rules, the places, the balance and storage;
`shield-of-faith.spec.js` plays with mouse and keyboard; `shield-of-faith.touch.spec.js`
plays on a phone by touch alone. `autoRun` in `ui.js` lets them stop the clock and call
`tick` themselves.

## Assumptions

- The name stays. It is from the Bible and is nobody's trademark. The one trace of another
  game's name, in the old storage key, is gone.
- Twelve places replace waves that went on for ever. The first is as the first wave was.
  After it, three more darts each time against 25 rays would soon have been too many for
  anyone, so their number levels off at 24, and they come closer together instead.
- Dark villages stay dark but for the three that may be lit again. The old game lit none,
  but it had no end to reach either.
- Villages go dark; nobody is shown to be hurt.
- Starting from a later place, or trying again, begins with six villages and a score of zero.
- After closing the page, a game goes on from the start of its place.
- The old best score is not brought over. It was earned on endless waves and had no name.
- Verses are from the King James Version, checked by script against a digital copy. Some are
  part of a longer verse.
