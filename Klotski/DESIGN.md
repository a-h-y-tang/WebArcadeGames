# Led to Water: design

## Concept

A sliding-block puzzle. One big piece has to be brought to the gate through a crowd of
smaller ones. The big piece is an ox, led out of his stall to drink (Luke 13:15).

The game was Klotski: one board, no levels, and a record of moves. The rules are the
same. The theme, the twelve stalls, dragging, undo, hints, the saved journey and the
high scores are new. The folder and the `klotski-` storage keys keep the old name so
that links still work.

## Files

| File | What it holds |
|---|---|
| `stalls.js` | each stall's name, verse, plan and aim |
| `board.js` | the rules of sliding and the solver; keeps no state |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the journey: all state, moves and points |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.

## Mechanics

**Board.** A string of 5 × 4 cells, with a letter for each piece. `slide()` gives the
board after one step, `reach()` every place one piece can get to by itself. A stall
is done when the ox stands before the gate.

**Moves.** `trail` holds the moves made, each with the board it began from. The same
piece going on adds nothing, and a piece back where its move began takes that move off
again. Undo pops the trail, so it gives the move back. Hints are counted in `spent`,
which undo does not touch. Starting over keeps the old board in `dropped`, so that one
more undo brings it back; it is not saved with the journey.

**Points.** Stall *n* is worth 100 × *n*, times aim ÷ moves, between a quarter and
the whole. The most a journey can pay is 7800.

**States.** `idle`, `playing`, `paused`, `cleared` (between stalls) and `over`, with
`won` for the twelfth stall.

| Stall | Aim | New |
|---|---|---|
| 1 Job's Oxen | 4 | room to learn in |
| 2 Abram's Herds | 7 | lambs |
| 3 Rebekah's Well | 10 | a crowd of lambs |
| 4 Rehoboth | 12 | posts |
| 5 The Well at Haran | 15 | manger and lambs together |
| 6 Succoth | 20 | posts beside the gate |
| 7 The Well in Midian | 26 | three mangers |
| 8 Elim | 33 | only two clear cells from here on |
| 9 The Land of Jazer | 42 | |
| 10 Bethlehem | 51 | |
| 11 Elisha's Field | 62 | |
| 12 Hezekiah's Stalls | 81 | the classic board |

The plans were picked from a search of the boards that are the same on both sides.

## The solver

`solve()` is a breadth-first search in which a piece going any distance is one step,
so its answer is always the shortest. It is used for hints and to check a saved
board; the aims are written in `stalls.js` and checked by the tests.

Pieces of one shape count as the same, which leaves at most about 26,000 boards.
Boards are kept as bits and one number each. A first version on strings took 0.66 s
for the last stall, too long for a phone; this one takes about 0.05 s on the same
computer.

A hint stands while its piece is on the way. It goes when another piece moves.

## Input

A dragged piece steps a cell once the pointer is 0.55 of a cell ahead. A press that
goes nowhere is a tap, and a flick shorter than that sends the piece one cell. Every
card ignores presses for its first 0.4 s, since they were meant for what it covered.

The live region tells screen readers which piece is picked up, where it is, which way
it can go, and what a hint advises.

## Screen

`fitBoard()` picks the largest cell the window has room for, up to 150 pixels. In a
short, wide window the figures and buttons go beside the stall. The canvas uses real
device pixels, up to three per CSS pixel, and is drawn only when something changes.
Pieces walk at 85 ms a cell, or jump if the browser asks for less motion.

## Saves

| Key | Value |
|---|---|
| `klotski-journey` | the journey in hand: `{ stall, score, board, moves }`, or `{ stall, score, ended }` until its score is entered |
| `klotski-scores` | the top five: `[{ name, score, stall }]` |
| `klotski-reached` | how many stalls are open |
| `klotski-name` | the last name used |

If the browser blocks storage, everything lasts as long as the page.

## Tests

`stalls.spec.js` checks the rules, the solver and every stall; `led-to-water.spec.js`
the play; `journey.spec.js` the saves, menus, scores and window sizes; and
`led-to-water.touch.spec.js` the phone.

## Bugs fixed

- Pieces could not be dragged, and could not be picked up at all by keyboard.
- Each cell was a move, but the README gave 81 as the best, which counts whole moves.
- An arrow key still held when the ox got out started the puzzle again at once.
- Any key started a game, `Ctrl` and `Tab` included.
- The game did not start in a browser that blocks storage.
- The board was a fixed 400 × 500 pixels, too tall for a small window.
- Closing the page lost the puzzle.

Found in review of the new version, and fixed: a piece still held when another stall
began was dragged about there, or stopped the drag with an error; and one stray `R`
threw away a long stall for good.

## Assumptions

1. **One piece going any distance is one move.** This is the usual count for this
   puzzle, and it makes dragging and the keys cost the same.
2. **Undo is free,** as it only takes back what was done. Hints are what cost.
   Starting over after hints gives their moves back, as playing the stall again would.
3. **There is no losing.** A journey ends at the twelfth stall or when the player ends
   it, so a puzzle never punishes slow thinking.
4. **Starting from a later stall may reach the high scores.** It gives up the points
   of the earlier ones, so it is no advantage.
5. **A journey replaced by a new one is entered in the scores** under the last name
   used, as is a score nobody signed, even if the page closes first.
6. **The old `klotski-best` is left alone and not shown.** It was a number of moves,
   not points.
7. **The layouts are made up as puzzles.** The Bible does not describe these stalls;
   each is named for a place or person with cattle or water in the verse shown.
8. **Verses are from the King James Version,** some shortened to one clause.
9. **No person has play-tested the difficulty.** It goes by the length of the shortest
   way.
