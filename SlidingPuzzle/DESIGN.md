# Pitch the Camp: design

## Concept

A sliding-tile puzzle on camps of different shapes. The tiles are the tents of the
tribes, and the tabernacle and some rocks stand still among them.

The game was Sliding Puzzle: one 4×4 board, numbers only, and one saved record. The
rules and the controls are the same. The theme, the twelve camps, Hobab, the saved
journey and the high scores are new. The folder and the `sliding-puzzle-` storage
keys keep the old name so that links still work. The plain numbered square board is
still in the collection, as the classic boards of [Story Mosaic](../FifteenPuzzle/).

## Files

| File | What it holds |
|---|---|
| `camps.js` | the tents, and each camp's name, verse and plan |
| `board.js` | the rules of sliding and the solver; keeps no state |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the journey: all state, moves and points |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`, and
`showSlide` and `redraw` in `draw.js`.

## Mechanics

**Board.** A flat array of cells: a tent's number, `GAP` or `WALL`. `makeCamp()`
works out the finished board, each cell's neighbours, and how far every cell is from
each tent's place.

**Mixing.** A camp starts finished and is mixed with random slides, so it can always
be put right. One that Hobab can finish in under four moves is mixed again.

**Moves.** One push of a line is one move. The arrow keys push one tent at a time,
so filling the gap the last push left, in the same direction, does not count again.
Otherwise the keys would cost more than the mouse.

**Several gaps.** A click sends a tent to the nearest gap in line. The arrow keys
fill the active gap; an arrow towards another gap, or `G`, makes that one active.

**Points.** Camp *n* is worth 100 × *n*, times aim ÷ moves, between a quarter and
the whole. The most a journey can pay is 7800.

**States.** `idle`, `playing`, `paused`, `cleared` (between camps) and `over`, with
`won` for the twelfth camp.

## Hobab

In Numbers 10:31 Moses asks Hobab to stay, "forasmuch as thou knowest how we are to
encamp in the wilderness, and thou mayest be to us instead of eyes."

`solve()` is a beam search. It goes forward one push at a time and keeps the 300
boards whose tents have the fewest steps left. If that fails it tries again with
1500 and then 6000. The answer is short, but not always the shortest, so a player
can beat the aim.

The way found when a camp is mixed sets the aim, and Hobab gives that same way out
as hints until the player leaves it. A hint costs three moves, so following him all
the way pays the least.

With one gap, half of all arrangements can never be finished. `canFinish()` tells by
parity, so a damaged save is not searched for a way that does not exist.

The plans were drawn with the solver in mind. Lanes one tent wide right round the
tabernacle made boards too hard for people and for the search, so most lanes are
two wide, and the narrower camps have three or four gaps.

## Screen

`fitBoard()` picks the largest cell the window has room for, up to 180 pixels. In a
short, wide window the figures and buttons go beside the board. It measures the root
element, not `innerWidth`, which grows when a phone zooms out. The canvas uses real
device pixels, up to three per CSS pixel, and is drawn only when something changes.

## Saves

| Key | Value |
|---|---|
| `sliding-puzzle-journey` | the journey in hand: `{ camp, score, board, moves, aim }`, or `{ camp, score, ended }` until its score is entered |
| `sliding-puzzle-scores` | the top five: `[{ name, score, camp }]` |
| `sliding-puzzle-reached` | how many camps are open |
| `sliding-puzzle-name` | the last name used |

The old `sliding-puzzle-best` was a number of moves, not points. It is left alone and
not shown. If the browser blocks storage, everything lasts as long as the page.

## Tests

`camps.spec.js` checks the plans and that every camp can be finished,
`pitch-the-camp.spec.js` the play, `journey.spec.js` the saves, menus, scores and
window sizes, and `pitch-the-camp.touch.spec.js` the phone.

## Bugs fixed

- The board was a fixed 480 pixels, too tall for a sideways phone or a small window.
- A slide by keys cost up to three moves where a click cost one.
- A swipe always moved the tent beside the gap, not the one under the finger.
- Tents jumped to their new place, so a push of three was hard to follow.
- Closing the page lost the puzzle.

Found in review of the new version, and fixed: a double tap on **Menu** could start a
new journey over the saved one; a score could be lost if the page closed as a journey
ended; a save with text for numbers hung the page; and a second tab could enter a
journey twice or close camps already reached. For the first of these, every card
ignores presses for its first 0.4 seconds.

## Assumptions

1. **The camps are twelve of those listed in Numbers 33,** in order, not all of them.
   Only the last plan follows the Bible's layout; the others are made up as puzzles.
2. **North is at the top** in the last camp, so Judah's side, the east, is on the
   right. The order of the three tribes along each side is not given in the text.
3. **Tent 13 stands for Moses, Aaron and his sons,** who camped to the east (Numbers
   3:38). "Aaron" fits on a tent.
4. **The Bible does not say whether Hobab agreed to go.** The game supposes he did.
5. **Verses are from the King James Version.** Some are shortened to one clause.
6. **There is no losing.** A journey ends at the twelfth camp or when the player ends
   it, so a puzzle never punishes slow thinking.
7. **Starting from a later camp may reach the high scores.** It gives up the points
   of the earlier ones, so it is no advantage.
8. **Mixing again is free.** It gives up the moves made, and scores compare to the aim
   of the new mix.
9. **A journey replaced by a new one is entered in the scores** under the last name
   used, as is a score nobody signed,
   even if the page closes first.
