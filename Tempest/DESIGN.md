# Spring Up, O Well — Design

## Concept

A tube shooter seen from above: the player runs round the rim while things climb the
lanes from below. It was built here as a homage to a trademarked arcade game. It keeps
those rules, with a name and a theme of its own: a keeper clears twelve wells named in
the Bible with splashes of water. Creatures are washed out; none is hurt.

## Mechanics

### A well

1. `queue` holds the creatures of the well in a shuffled order. One comes out at the
   bottom every `gap` ms.
2. They climb. At the rim they step round toward the keeper.
3. When the queue and the well are both empty, the well is clear.

`WELLS` in `wells.js` holds everything that differs:

| Well | Name | Shape | New |
|---|---|---|---|
| 1 | Beer-lahai-roi | Ring | Beetles |
| 2 | Beersheba | Seven sides | Clods |
| 3 | The City of Nahor | Square | Geckos |
| 4 | Esek | Open channel | Ends that cannot be passed |
| 5 | Sitnah | Triangle | Frogs |
| 6 | Rehoboth | Wide and open | Briers |
| 7 | The Field of Haran | Oval | All five kinds |
| 8 | The Well of Midian | Cross | Corners |
| 9 | Elim | Four-leaved | More lanes |
| 10 | Beer | Open zigzag | Ends again, and faster |
| 11 | Bethlehem | Star | Points and hollows |
| 12 | Jacob's Well | Deep ring | The longest queue |

### Lanes and depth

A lane is the strip between two neighbouring points of the rim. In an open well the
last point does not join the first. `depth` runs from 0 at the bottom to 1 at the rim.
`gap(a, b)` is the signed way from lane to lane, the shorter way round if there is one.

A creature between lanes has a `dir` and a `hop` from 0 to 1. `placeOf()` turns these
into a lane number with a fraction, used for drawing, hitting and being hit.

### Splashes

At most four run at once. A splash washes out the first creature it passes and is
spent. It catches whatever is nearer to its lane than to the next one. A creature
stepping across at the rim strikes when it is seven tenths of the way, so there is a
short moment in which it can still be washed off. Holding the key catches it often, not
always: with a wider reach, standing still and pouring won most wells.

### Thorns

`thorns[lane]` is the height of the thorns there. A brier raises it as it climbs, up to
0.7, and is then gone. Splashes stop at the thorns and cut them back, so whatever is
below is sheltered.

### Being struck

It costs one strength, sends every creature back down and gives 1.5 s of safety.

### Points and high scores

Points are in the [README](README.md). The list holds five scores, best first; between
equals the older stays ahead. A score that makes it asks for a name. If the game is
left, or the page closed, before one is given, it is kept under the last name used. A
phone may close a hidden page without telling it, so the score is put by when the page
is hidden and claimed the next time the game opens.

## Controls

See the [README](README.md). Keys come before a finger. A finger or the mouse leads the
keeper to the lane it is held on.

Play can stop between a press and its landing, so menus ignore presses for the first
half second after a well or a game ends, and ignore the repeats of a held key.

## Screens

`state` is `idle`, `running`, `paused`, `cleared` (a well done), `over` or `won`. One
card (`showScreen()`) serves for all but `running`.

`fitBoard()` makes the well as large as the window allows. Upright phones have the
touch buttons in a strip below it; in a short, wide window the figures move beside it.
The canvas is drawn at the screen's own resolution.

## Code layout

| File | Contents |
|---|---|
| `wells.js` | The shapes, the creatures, the twelve wells |
| `scores.js` | Everything saved in the browser, checked as it is read |
| `game.js` | The state of a game and `step()` |
| `draw.js` | Drawing only |
| `ui.js` | Menus, input, fitting the screen, the main loop |
| `tests/rules.spec.js` | The rules, and a bot that must get through every well |
| `tests/well.spec.js` | Menus, scores, saves, keys, mouse, window sizes |
| `tests/well.touch.spec.js` | Play on an emulated phone |

The scripts share the global scope, as in the other games here, so that the tests can
drive the engine directly. `step()` cuts a slow frame into pieces of 16 ms at most, and
random numbers come from a seeded generator, so a game can be repeated exactly.

### Saved in localStorage

| Key | Contents |
|---|---|
| `springup-reached` | How many wells are open |
| `springup-scores` | The top five |
| `springup-name` | The last name signed |
| `springup-unsigned` | The score of a game hidden in the background, until it is shown again |

If the browser refuses storage, all of this is kept in memory until the page closes.

## Bugs fixed

1. A shot already far down a lane destroyed anything that stepped into the lane behind
   it.
2. Firing relied on the keyboard's own repeat, so holding fire stopped as soon as an
   arrow was pressed.
3. A fire key still held when the last life went started a new game at once, so the
   result was never seen.
4. The game did not start in a browser that blocks storage.
5. Ctrl+P paused the game, and Ctrl+A or Ctrl+D moved.
6. Leaving the window did not pause.
7. The best score was saved only at the end of a game, so closing the page lost it.
8. The board was a fixed 600 × 600: cut off in short windows and blurred on phones.

## Assumptions

- The folder and catalogue id stay `Tempest` and `tempest`, so links keep working.
- Twelve wells replace the endless levels: more levels were asked for, and the variety
  is in the shapes. The old best score is not carried over, because it was from an
  endless game with other points. It is left in the browser untouched.
- Losing a life used to clear the well. Now everything slips back down instead, so
  being struck is never a way to finish a well.
- The rising water gives no points, as before, and a spring left unused gives some.
- After losing, the same well can be tried again with a score of 0.
- Closing the page ends the game. Its score and the wells it opened are kept, but it
  cannot be taken up again halfway.
- With the game open in two tabs, opening the second claims the score put by in the
  first, which may then be listed twice. That is rarer than a phone closing a page.
- The Bible gives no shape for any well. The shapes are made up.
- Verses follow the King James Version, some shortened.
- Difficulty was set with a bot that looks up every 0.4 s and moves nine lanes a second.
  It clears every well most of the time, and one that stands still loses nearly always.
  No person has play-tested it.
