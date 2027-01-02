# Fruit Slice: design

## Concept

A short game of quick hands. Fruit is thrown up in arcs and the player draws strokes through
it. The theme is the harvest of the Bible's orchards: the blade is the pruninghook of
Isaiah 2:4, and the thing to avoid is the stones that a vinedresser clears out (Isaiah 5:2).

The name is a plain description and is unchanged. The rules are the ones the game always had:
three lives, a fruit dropped costs one, one bad hit ends it, and more fruit in a stroke pays
more.

## Files

| File | Holds |
|---|---|
| `orchards.js` | The fruit, and the twelve orchards as data |
| `game.js` | The rules: waves, flight, cutting, scoring. It does not touch the page |
| `scores.js` | Everything kept in local storage |
| `draw.js` | The picture. It reads a run and never changes one |
| `ui.js` | Cards, blade, keys, fitting the screen, main loop |

They are plain scripts that share one scope, so the game opens from a file with no build.

## Mechanics

- **Board.** 600 × 600 units, whatever the size on screen.
- **Time.** Steps of 1/120 s, so flight is the same at any frame rate.
- **Throws.** `throwUp` picks where a thing will come down and works out its sideways speed
  from that and the wind. Nothing can leave by the sides.
- **Waves.** `scatter` (each on its own), `row` (abreast), `stream` (one after another) and
  `cross` (from both sides). Each has at least one fruit and at most two stones, and a stone
  never comes up where a fruit does.
- **Cutting.** A movement of the blade is a line between two points. Things on it are met in
  the order the blade comes to them. A stone or a full basket ends it there, so fruit before
  a stone counts and fruit behind it does not.
- **Reach.** A fruit is cut up to 4 units outside its edge. A stone counts as four fifths of
  its size. Doubt goes in the player's favour both ways.
- **Combo.** Counted over the whole stroke, with at most 0.5 s between two fruit.
- **End of an orchard.** When `goal` fruit are cut. A lost life comes back, up to three.

**Difficulty** was measured with a simulated player, `playOrchard` in the test helpers. It
needs about half a second between strokes and misjudges where things are. With three lives it
clears the first eight orchards about nine times in ten and the last about four in ten. The
tests hold that every orchard can be cleared and that the last ones are harder than the first.
No person has play-tested the balance.

## Screens

`menu`, `scores`, `playing`, `paused`, `cleared`, `over` and `won`. Every screen but
`playing` is the same card with other words, and the game behind it is `inert`. Presses are
ignored for half a second after play ends by itself, because they were meant for the game.
Leaving the window pauses.

## High scores and saving

| Key | Holds |
|---|---|
| `fruitslice-scores` | The top five: `{ name, score, orchard }` |
| `fruitslice-save` | `{ orchard, score, lives, earned }`: the score at the start of the orchard, the lives now, the score now |
| `fruitslice-reached`, `-name` | Orchards open, last name used |
| `fruitslice-best` | The old game's one best score. Read, never written |

A score goes on the list the moment a harvest ends, under the last name used. Signing it only
changes the name, so closing the page at the name box loses nothing. Between equal scores the
older stays ahead. Going on with a harvest begins its
orchard again with `score`, so nothing is won twice; leaving it for a new one puts `earned` on
the list. What is read back is checked,
and if storage is blocked things are remembered until the page is closed.

## Any screen

`fitBoard()` gives the board the largest square there is room for and backs it with the
screen's own pixels. On a phone held upright the pause button has a strip below it; held
sideways the figures stand to the left of the board. Scenery is painted once for each size.

## Bugs fixed in this pass

1. Combos hardly ever counted. They were looked for within one mouse event, and a real stroke
   is dozens of events.
2. Fruit hardly rose past the middle of the board, so half the picture was never used.
3. A second finger dragged the blade across the board to itself and cut everything between.
4. A button let go outside the window, or a touch the system took away, left the blade down.
5. The game ran on behind other windows and tabs.
6. `Ctrl+P` paused the game and stopped the browser from printing.
7. Flight was worked out once a frame, so arcs differed with the frame rate.
8. A wave could be nothing but bombs, and things could be thrown on top of each other.
9. Strokes that began just outside the board did nothing.
10. The canvas ignored the screen's pixel ratio, so it was blurred on phones.

## Tests

`rules.spec.js` covers the rules, the orchards, the balance and storage;
`fruit-slice.spec.js` plays with the mouse; `fruit-slice.touch.spec.js` plays on a phone by
touch alone. `autoRun` in `ui.js` lets them stop the clock and call `tick` themselves. The
old tests were rewritten, since the code that they called has been replaced.

## Assumptions

- Bombs are now stones. That changes the art and the word, not the rule.
- The game used to go on for ever. It now ends after the twelfth orchard, so that there is a
  harvest to finish. To play on, start again for a better score.
- The old best score becomes a row of the top five, signed "Friend". The scoring of fruit is
  the same, so it can be compared with new ones.
- There is no way to cut with the keyboard. The game is about drawing strokes, and there was
  none before. Menus and pausing do work by keyboard.
- A tap does not cut, as before. The blade has to move.
- "Apples" are drawn golden, after Proverbs 25:11.
- Verses are from the King James Version, checked by script against a digital copy. Some are
  part of a longer verse, and "…" shows words left out.
