# Boar out of the Wood: design

## Concept

A keeper guards a vine at the foot of a field of hedges and stone walls. Boars come out of
the wood at the top, wander down towards the vine and toss clods of earth. The keeper
slings stones at them, one at a time. Hedge breaks at a touch, from either side; stone
never does. Drive off every boar to clear the field. If anything hits the vine, it is over.

The rules are those the game always had. It was called Tank Battle, and its tanks, its brick
and steel and its eagle to defend were all taken from a trademarked arcade game. Psalm
80:12-14 tells of the same things in its own words: a vine, its hedges broken down, and the
boar out of the wood that wastes it. So the setting is that psalm, and the twelve fields are
vineyards of the Bible.

## Files

Classic scripts, loaded in this order, so the tests reach every name.

| File | Holds |
|---|---|
| `fields.js` | The twelve fields as data: a map, a verse, a time of day |
| `game.js` | The rules. They work on a plain `run` object and touch neither the page nor the clock |
| `scores.js` | Everything in `localStorage`, checked on the way back in |
| `draw.js` | The picture. Reads a run, never changes one |
| `ui.js` | Figures, cards, keys, fitting the screen and the frame loop |

`step(run, input)` returns what happened (`hit`, `broke`, `stopped`, `hurt`, `end`) and the
interface shows it.

## Mechanics

- **Field.** 15 × 15 cells of 32 units. The clock moves in steps of 1/120 s, whatever the
  screen does. Each map is written as its left half and mirrored.
- **Walking.** Keeper and boars are 28 units wide and walk along the lanes. Turning lines
  them up with the nearest lane, so nobody sticks on a corner. What blocks them stops them
  flush against it.
- **Shots.** Each walker has one in the air at a time. Clods pass over other boars. Stones
  and clods both break hedge, stop at stone and destroy the vine.
- **Boars.** They come in turn from the left, the middle and the right of the top edge, a
  few at a time. Every second or so a boar chooses a way: a little under half the time
  towards the vine or the keeper, and otherwise any way at all.
- **Keeper.** A clod costs a life. The keeper is away for a second and comes back sheltered
  for two. The field goes on meanwhile.

| By field, `n` from 1 | |
|---|---|
| Boars | 6, and one more every other field, up to 12 |
| Speed of a boar | `56 + 2n` units a second; the keeper's is 105 |
| Seconds between clods | about `1.73 - 0.03n` |
| Boars at once | 3, and 4 from field 7 |

**Difficulty** was measured, not guessed. `playField` in the test helpers looks up about
four times a second, fails to notice one clod in four, and walks to wherever it has a clear
line to the boar nearest the vine. The tests hold that it clears the first field more often
than not and can clear every other.

## Screens

`menu`, `scores`, `playing`, `paused`, `cleared`, `over` and `won`. Every screen but
`playing` is the same card with other words, and the game behind it is `inert`. Presses are
ignored for half a second after play ends by itself, because they were meant for the game.
Leaving the window pauses.

## High scores and saving

| Key | Holds |
|---|---|
| `boaroutofthewood-scores` | The top five: `{ name, score, field }` |
| `boaroutofthewood-save` | `{ field, score, lives }`: the score at the start of the field, the lives now |
| `boaroutofthewood-reached`, `-name` | Fields open, last name used |

A score goes on the list the moment a game ends, under the last name used. Signing it only
changes the name, so closing the page at the name box loses nothing. Between equal scores
the older stays ahead. A lost life is saved at once. A game left for a new one still counts.
If storage is blocked, things are remembered until the page is closed.

## Any screen

`fitBoard()` gives the board the largest size there is room for and backs it with the
screen's own pixels. On a phone held upright the touch buttons have a strip below it; held
sideways the board goes between them and the figures stand above the right ones.

## Bugs fixed in this pass

1. A keeper who came back where a boar was standing was stuck in it, and so was the boar.
2. A key held while the window lost focus stayed held, and the game ran on behind other windows.
3. `Ctrl+P` paused the game instead of printing, and `Ctrl+S`, `A`, `D` and `W` were swallowed.
4. The next level began in the same frame that the last enemy fell, with no sign of it.
5. Turning made the tank jump up to half a cell on the screen. It now glides into the lane.
6. From the eighth level enemies were faster than the player, and grew faster for ever.
7. The canvas was a fixed 480 pixels: blurred on phones and small on a large screen.
8. A blocked `localStorage` stopped the game from loading at all.

## Tests

`rules.spec.js` covers the rules, the fields, the balance and storage;
`boar-out-of-the-wood.spec.js` plays by keyboard; `boar-out-of-the-wood.touch.spec.js` plays
on a phone by touch alone. `autoRun` in `ui.js` lets them stop the clock and call `tick`
themselves.

## Assumptions

- The folder stays `TankBattle/`, as it has for other renamed games. The catalogue id is new.
- Boars that are hit run back to the wood. Nothing is killed.
- Twelve drawn fields replace levels made by chance that went on for ever. The first is the
  same kind of map as the old first level, with as many enemies, as fast.
- Hedge left standing pays points, and so do lives after the last field. Without them
  everyone who got as far had nearly the same score, and a best five would mean little.
- Each field is a stretch to be saved: after closing the page it begins again.
- The old best score is not brought over. It was earned on endless levels and had no name.
- Losing the vine still ends the game at once, as losing the base did. To make up for it,
  any field reached can be started from.
- Verses are from the King James Version, checked by script against a digital copy. Some are
  part of a longer verse.
