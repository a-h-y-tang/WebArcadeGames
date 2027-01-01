# Feast of Booths: design

## Concept

A logic puzzle about keeping the feast of Leviticus 23, when Israel lived in shelters
of branches for seven days. Palms already stand in the camp, and the player works out
where each one's booth goes. There is no clock and no losing: the only pressure is the
wish to put no booth in the wrong place and to ask for no hint.

It is one of the "tents and trees" family. The rules, the name, the three-way click
and the endless fresh camps are as they were. The journey of twelve camps, scoring,
hints that explain, undo, saving, high scores and keyboard play are new.

## Files

| File | What it holds |
|---|---|
| `camps.js` | the twelve camps of the journey: name, verse, board |
| `rules.js` | the rules, the solver, the reasoning and the generator; touches no state |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the moves, the scoring and the journey |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `refresh`, `showScreen` and `hideOverlay` in `ui.js`.

## Mechanics

**Rules.** A camp is finished when every row and column has its number of booths, no
two booths touch even at a corner, and every palm can be given a booth of its own
beside it. The last is more than counting: two booths can stand beside one palm while
another has none. `maxMatching` pairs them off (Kuhn's algorithm).

**Squares.** A click goes open → booth → sand → open, and a right-click the other way.
Sand is the player's note that nothing goes there. Pressing a number sweeps the rest
of that row or column to sand once all its booths are up.

**Reasoning.** `reason()` works a camp as a player would, one step at a time, and says
why for each:

1. a square beside no palm is bare;
2. a line with all its booths has no more, and a line that needs every square it has
   left gets them (`line`);
3. nothing stands round a booth;
4. a palm with one square left must use it (`palm`);
5. only when those run out: if the palms could not all be served without a square, it
   holds a booth (`match`), and if a booth there would leave a palm with none, it does
   not.

`deduceCamp` runs it to the end, to test a new camp. A hint runs it from the player's
own board to the next booth.

**Hints.** Wrong booths and sand are taken away first, all together. If there are
none, the next booth is pitched for good (with a pennant on it), the squares round it
are swept, and so are the squares the reason depends on, so that it can be seen. The
row, column or palm it rests on is ringed. Undo cannot go back past a hint.

**Scoring.** 100 for each booth the camp needs, half of it for care. Each booth pitched
over that number takes 10 from care, and each hint takes 100 from the whole, so hints
alone pay 0. A booth counts only once the player goes on to another square with it
standing (`trying` in `game.js`). Without that, a click on the way to sand would cost 10.

**Fresh camps.** The generator scatters booths and palms and keeps the first camp that
has one answer and can be reasoned out. Fresh camps pay nothing and are not saved. The
journey waits in its save meanwhile.

**States.** `menu`, `playing`, `cleared` (the card after a camp) and `over`. `mode` is
`journey` or `fresh`, and `underway` says whether there is a journey to go on with.

## Camps

The boards are written as their answers, with `P` for a palm and `B` for a booth. They
were made by a throwaway script that ran the game's own generator and chose by how
many `match` steps a camp needs. The tests check every one with `countSolutions` and
`deduceCamp`, which work in different ways.

## Screen

The board is the largest square its grid row leaves free (`container-type: size`), so
no script sizes it. In a short, wide window the figures and tools move beside it. A
`ResizeObserver` gives the canvas real device pixels. Every state is told by shape as
well as colour. The card after a camp waits a moment, so that the finished camp is
seen, and cannot be pressed until it shows.

A press acts when it is let go on the square it began on. A finger held for `HOLD_MS`
does what a right-click does. A second finger cancels the press.

## Saves

| Key | Value |
|---|---|
| `feastofbooths-bests` | the most each camp has paid |
| `feastofbooths-reached` | how many camps are open |
| `feastofbooths-journey` | `{ camp, score, placed, hints, marks, fixed }` |
| `feastofbooths-scores` | the top five: `[{ name, score, camp }]` |
| `feastofbooths-name` | the last name used |

If the browser blocks storage they last as long as the page. A board that does not fit
its camp is dropped, and a score higher than the camps before it could have paid is
refused. A top five score nobody signs, or a journey dropped for a new one, is kept
under the last name used.

## Bugs fixed

- Every visit dealt the same fresh camps in the same order.
- The finished camp was covered at once by the panel that praised it.
- Nothing said why a camp with every number right was not finished, when a palm had
  been left without a booth.
- A hint pitched the next booth but left wrong ones standing, and gave no reason.
- On a phone there was no way to the right-click.
- The canvas was a fixed 460 pixels: blurred on phones, small on desktops.
- The board could not be played with a keyboard or a screen reader.
- The generator could, very rarely, deal a camp with more than one answer.

## Assumptions

1. **The name stays.** It is the Bible's own name for the feast, not a trademark.
2. **The camps follow Israel's journey** in Numbers 33, then Gilgal (Joshua 4) and the
   feast kept at Jerusalem (Nehemiah 8). Succoth, the first, means "booths". The
   boards are made up, not plans of the places. The Bible does not say that the feast
   was kept at each stop. Verses are from the King James Version, some shortened.
3. **Booths from hints cannot be moved.** Before, they could.
4. **Starting from a later camp can reach the high scores.** It means fewer camps to
   score in, so it is no advantage.
5. **The branch is `feast-of-booths`**, as the brief asks.
