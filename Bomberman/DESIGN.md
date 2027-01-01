# Fallow Ground: design

## Concept

A farmer breaks up fallow ground: a field of stones grown over with thorns, with serpents
among them. He lays a bundle of sticks, which blazes up two seconds later in the shape of a
plus sign. Fire burns thorns away and drives serpents into the ground; stone stops it. It
burns the farmer too. Drive off every serpent to clear the field.

The rules are those the game always had. It was called Bomberman, which is a trademark of
Konami, and so were its bombs, bricks and figures borrowed from there. Burning off thorns to
make a field is as old as farming, and the Bible speaks of it often: Jeremiah 4:3 gives the
game its name, Ecclesiastes 10:8 puts the serpent in the hedge ("whoso breaketh an hedge, a
serpent shall bite him") and Acts 28:3 has the bundle of sticks, the fire and the viper.

## Files

Classic scripts, loaded in this order, so the tests reach every name.

| File | Holds |
|---|---|
| `fields.js` | The twelve fields as data: a plan, a verse, a time of day |
| `game.js` | The rules. They work on a plain `run` object and touch neither the page nor the clock |
| `scores.js` | Everything in `localStorage`, checked on the way back in |
| `draw.js` | The picture. Reads a run, never changes one |
| `ui.js` | Figures, cards, keys, fitting the screen and the frame loop |

`step(run, input)` returns what happened (`lit`, `burnt`, `caught`, `found`, `hurt`, `end`)
and the interface shows it.

## Mechanics

- **Field.** 13 × 11 cells with stone all round. The clock moves in steps of 1/120 s,
  whatever the screen does. Each plan is written as its left half and mirrored. Where a plan
  has `.`, thorns have come up 72 times in 100, so no two games are quite the same.
- **Walking.** From cell to cell, 0.13 s each for the farmer. Stone, thorns and bundles stop
  farmer and serpents alike. Of the keys held, the latest that leads anywhere wins, so a
  turn can be held ready before the gap comes.
- **Bundles.** One at a time at first, one to a cell. After 2 s it blazes: its own cell and
  `reach` cells each way, for half a second. Stone stops the fire; thorns stop it and burn.
  Fire that touches another bundle sets it off at once.
- **Gifts.** Five are hidden under the thorns of each field: three jars of oil (the fire
  reaches one cell further) and two bundles (one more may lie at a time). Both stop at six,
  and are kept from field to field and when a life is lost.
- **Serpents.** They go straight on until something is in the way, and then any way that is
  open.
- **Farmer.** Fire or a serpent's touch costs a life. He comes back to the first corner,
  sheltered for two seconds.

| By field, `n` from 1 | |
|---|---|
| Serpents | `2 + n` |
| Seconds a serpent takes to a cell | `0.428 - 0.008n` |

**Touch.** Farmer and serpent touch when they are drawn less than 0.6 of a cell apart, and
each is burnt by the cell that the middle of it is over. So what counts is what is seen.

**Difficulty** was measured, not guessed. `playField` in the test helpers fetches gifts,
burns thorns, lays bundles in the way of serpents and steps out of the fire, but it hesitates
and now and then overlooks a serpent. The tests hold that it clears the first field more
often than not and can clear every other, starting each with nothing but one bundle.

## Screens

`menu`, `scores`, `playing`, `paused`, `cleared`, `over` and `won`. Every screen but
`playing` is the same card with other words, and the game behind it is `inert`. Presses are
ignored for half a second after play ends by itself, because they were meant for the game.
Leaving the window pauses.

## High scores and saving

| Key | Holds |
|---|---|
| `fallowground-scores` | The top five: `{ name, score, field }` |
| `fallowground-save` | `{ field, score, lives, reach, most }`: as at the start of the field, but the lives of now |
| `fallowground-reached`, `-name` | Fields open, last name used |

A score goes on the list the moment a game ends, under the last name used. Signing it only
changes the name, so closing the page at the name box loses nothing. Between equal scores
the older stays ahead. A lost life is saved at once. A game left for a new one still counts.
If storage is blocked, things are remembered until the page is closed.

## Any screen

`fitBoard()` gives the board the largest size there is room for and backs it with the
screen's own pixels. On a phone held upright the touch buttons have a strip below it; held
sideways the board goes between them and the figures stand above the right ones.

## Bugs fixed in this pass

1. Farmer and serpent could change places and walk through each other unharmed.
2. A gift was lost when a serpent happened to begin on the thorns that hid it.
3. Two bundles going off together burnt through two layers of thorns, or one, depending on
   which had been laid first.
4. Coming back to a corner with a bundle in it, one could be burnt again at once.
5. A key held while the window lost focus stayed held, and the game ran on behind other windows.
6. `Ctrl+P` paused the game instead of printing, and `Ctrl+S`, `A`, `D` and `W` were swallowed.
7. Walking was a little faster or slower with the screen's frame rate.
8. A press shorter than a step between cells was lost.
9. The next level began in the same frame that the last enemy fell, and any key held when
   the last life went started a new game before the score could be read.
10. The canvas was a fixed 520 × 440 pixels: blurred on phones and small on a large screen.

## Tests

`rules.spec.js` covers the rules, the fields, the balance and storage;
`fallow-ground.spec.js` plays by keyboard; `fallow-ground.touch.spec.js` plays on a phone by
touch alone. `autoRun` in `ui.js` lets them stop the clock and call `tick` themselves.

## Assumptions

- The folder stays `Bomberman/`, as it has for other renamed games. The catalogue id is new.
- Serpents slip into the ground from the fire. Nothing is killed.
- Twelve drawn fields replace levels that went on for ever on one plan. The first is the old
  plan, with as many serpents, as slow.
- The fifth and ninth field begin with one more life, up to five, and lives left after the
  last field pay points. The old game gave none, but it had no end to reach either.
- Oil and bundles stop at six. Without a limit the fire filled the field.
- Starting from a later field, or trying again, begins with one bundle and a score of zero.
- Each field is a stretch to be saved: after closing the page it begins again.
- The old best score is not brought over. It was earned on endless levels and had no name.
- Verses are from the King James Version, checked by script against a digital copy. Some are
  part of a longer verse.
