# Ultimate Tic-Tac-Toe

Nine boards of noughts and crosses, three by three. **The cell you play decides
which board your opponent must play in next.** Win three boards in a row to win.

![Ultimate Tic-Tac-Toe](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to build.

1. You are **X**. The first move may go in any board that is open.
2. Your cell sends O to the matching board: play a top right cell, and O must play
   in the top right board. O's move sends you in the same way.
3. Three in a row wins a small board. A full board with no line counts for nobody.
4. If you are sent to a board that is won, full or closed, you may play in any open one.
5. Three small boards in a row win the game. If every board is finished without
   that, the game is a draw.

The boards you may play in are lit, with a gold edge. Pointing at a cell with a mouse, or
moving to it with the arrow keys, outlines where it would send your opponent.

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Play | Click a cell, or the arrow keys and **Enter** | Tap a cell |
| Take back a move | **U** or Undo | Undo |
| Hint | **H** or Hint | Hint |
| Start this game again | **R** or Restart | Restart |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

### The journey

- There are twelve rounds, each with a proverb about thinking ahead. O generally plays better
  as they go on. Some rounds let O start, begin with marks on the board, or have a
  closed board (striped).
- Win a round to go on to the next. You have three tries. Losing uses one; a draw
  does not.
- A win pays 100 points, 20 for each round number and 15 for each board you are
  ahead, less 30 for each hint, undo or restart, but never under 50.
- The five best scores are kept in your browser with the name you sign. See them, and
  your wins, draws and losses, with **High scores** on the menu.
- Your journey is saved after every move. Close the page and continue later, or
  choose **End journey** on the menu to sign your score.
- Once you have reached a round you can start from it, with a score of 0.

**Two players** is a plain game for two people sharing a screen.

### Tips

- Before you play, look at the board you are sending O to. Can O win it?
- The centre board is in four of the eight winning lines; a corner is in three.
- Sending your opponent to a finished board gives them the choice of any other.

## Tests

From the repository root:

```powershell
npm install
npx playwright test UltimateTicTacToe/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
