# Ark Loading: design

## Concept

A box-pushing puzzle. Noah pushes crates of food onto the marks in each room of the ark
(Genesis 6:21). The name, rules and keys are those the game has always had, and its six rooms
are rooms 1 to 6. Six harder rooms, aims, points, hints, walking by touch, the saved game and
the high scores are new.

## Files

| File | What it holds |
|---|---|
| `rooms.js` | each room's name, verse, aim and plan |
| `board.js` | the rules, the shortest walk and the solver; keeps no state |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the game: all state, moves and points |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.

## Mechanics

**Position.** `{ noah, crates }`, never changed once made. `stepFrom()` gives the position
after a step, or null if a wall or a second crate is in the way.

**Moves.** Every step is a move, pushing or not. `trail` holds the steps with the position
each began from, so undo only has to pop it. Hints are counted in `spent`, which undo does not
touch. A reset keeps what it gave up in `dropped`, so that undo can bring it back.

**Points.** Room *n* is worth 100 × *n*, times aim ÷ moves, between a quarter and the whole.
The most a game can pay is 7800.

**States.** `idle`, `playing`, `paused`, `cleared` (between rooms) and `over`, with `won` for
the twelfth room.

| Room | Crates | Aim |
|---|---|---|
| 1 The Door in the Side | 1 | 3 |
| 2 Rooms in the Ark | 1 | 6 |
| 3 The Window | 2 | 3 |
| 4 Within and Without | 2 | 13 |
| 5 The Covenant | 3 | 15 |
| 6 Two of Every Sort | 3 | 21 |
| 7 All Food That Is Eaten | 4 | 35 |
| 8 As God Commanded | 4 | 40 |
| 9 All Thy House | 4 | 51 |
| 10 Yet Seven Days | 4 | 58 |
| 11 Two and Two | 4 | 70 |
| 12 The LORD Shut Him In | 4 | 97 |

Rooms 7 to 12 were picked from rooms made at random. Each was searched backwards from the
finished room, and those that need many pushes and many changes of crate were kept.

## The solver

`solve()` is a breadth-first search over every position, so its answer is the fewest moves.
The floor is numbered from 0 and a set of crates is one bit for each cell, which is why a room
may have at most 31 cells of floor. Pushes onto dead cells, from which no mark can be reached,
are skipped.

It gives hints, and tells when a room can no longer be finished. If a room can be finished
from some position it can be from every earlier one, so the number of moves to undo is found
by halving. The aims are written in `rooms.js` and checked by the tests.

## Input

A tap on the floor walks there by the shortest way. A tap on a crate walks up to it, or pushes
it if Noah is already beside it. A drag takes a step for each 0.7 of a cell, and a short flick
takes one. The arrow pad is the shared touch layer. Every card ignores presses for its first
0.4 s, since they were meant for what it covered.

## Screen

`fitBoard()` picks the largest cell the window has room for, up to 110 pixels. Half of the
outer wall is left out of the picture to give the floor more room. On a phone held upright the
buttons share the strip of the arrow pad; in a short, wide window the figures and buttons go
beside the board. The canvas uses real device pixels, up to three per CSS pixel, and is drawn
only when something changes. A step takes 95 ms, or none if the browser asks for less motion.

## Saves

| Key | Value |
|---|---|
| `ark-loading-game` | the game in hand: `{ room, score, spent, path }`, or `{ room, score, ended }` until its score is entered |
| `ark-loading-scores` | the top five: `[{ name, score, room }]` |
| `ark-loading-fewest` | the fewest moves for each room, 0 for none |
| `ark-loading-reached` | how many rooms are open |
| `ark-loading-name` | the last name used |

`path` is a letter for each step (`u r d l`). It is walked again from the start of the room, so
a damaged save can never give a position that play could not, and undo still works after a
reload. If the browser blocks storage, everything lasts as long as the page.

## Tests

`rooms.spec.js` checks the rules, the solver and every room; `ark-loading.spec.js` the play;
`game.spec.js` the saves, menus, scores and window sizes; and `ark-loading.touch.spec.js` the
phone.

## Bugs fixed

- An arrow key pressed on the title started a new game at room 1, whatever had been reached.
- `N` skipped the room at once, with no way back to it.
- One stray `R` threw away a long room for good.
- `Space` or `Enter` still held when a room was loaded ran on to the next.
- Keys with `Ctrl` or `Cmd` held also reached the game.
- The board was a fixed 600 × 600 pixels, too tall for many windows, and on a phone the whole
  page was shrunk to fit.
- Closing the page lost the game.

Found in review of the new version, and fixed: a press on Reset in the moment between the last
push and the card threw the loaded room away.

## Assumptions

1. **The name stays.** It is not a trademark. Another game's title was in the code and in the
   keys of the saved records; it is gone from the comments, and the old keys are only read, so
   records from before still count.
2. **The rooms keep their order,** though room 3 is shorter than room 2, so that old records
   stay with their rooms.
3. **Undo is free,** as it only takes back what was done. Hints are what cost.
4. **There is no losing.** A game ends at the twelfth room or when the player ends it.
5. **Leaving a room opens the next one,** as `N` always did. It now asks first.
6. **Starting from a later room may reach the high scores.** It gives up the points of the
   earlier ones, so it is no advantage.
7. **A game replaced by a new one is entered in the scores** under the last name used, as is a
   score nobody signed, even if the page closes first.
8. **Verses are from the King James Version,** some shortened. The Bible does not describe
   these rooms; they are named for the verses shown.
9. **A room can be loaded again from its card,** as `R` always allowed. Its points are taken off
   first, so it pays once, and a worse second try pays less.
10. **No person has play-tested the difficulty.** It goes by the fewest moves and pushes.
