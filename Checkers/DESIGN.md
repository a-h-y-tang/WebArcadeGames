# Checkers — Design

## Concept

Checkers, or draughts, against the computer at twelve tables set out around a church,
from the front porch to the elders' table. The name is the game's ordinary one and
nobody's trademark, so it stays. You are still red, and the computer is still black.

## Mechanics

The rules are American checkers, unchanged from the first version:

- Men move one square diagonally forward. Kings move one square either way.
- A piece jumps an enemy next to it into the empty square beyond. A jump must be
  taken when there is one, and goes on as long as it can.
- A man that reaches the far row is crowned, and its turn ends there.
- A side with no pieces, or no move, loses.

Draws are new. Before, two kings could chase each other for ever. A game is drawn when
a position comes up three times, or after 40 moves each without a jump or a man moved.

### The twelve tables

`tables.js` holds each table's verse, tip, board colours and the strength of the
computer there. You go first at odd tables and Black at even ones, as players take
turns to do.

### The run, tries and score

- A win pays `winPoints()` and opens the next table. A loss takes one of three tries.
  A draw takes nothing and is played again.
- Hints, undos and restarts each cost points, never tries. Going back part way through
  a jump is free, since nothing has been learnt by it.
- The run ends at the last try, after table twelve, or by choice from the menu.

## Controls

Listed in [README.md](README.md). They are the same as before, choose a piece and then
a square, with the keyboard added. Turns, hints and the square under the keyboard
cursor are read out through a live region, by the usual numbers, 1 to 32.

A jump can be played by clicking its next square or any square further along. What is
then forced is played for you. Only at a fork does the game wait for the next click.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **"More levels" are tables with a stronger computer.** The rules are not altered.
- **No Bible theme on the board itself.** The project's guide leaves classic board
  games free of one; the tables and verses are a light touch.
- **The top five is for runs**, not single games.
- **R restarts the game**, as before, but now costs points like an undo and can itself
  be undone.
- **Undo, and the count towards a draw, do not reach back past reloading the page.**
  Only the position is saved.
- **Quotations are from the King James Version**, some shortened.
- **The branch is `checkers-polish`**, because `checkers` is still there from the pull
  request that first added the game.
