# Nine Men's Morris

The old board game of making mills, against the computer in twelve places around an
abbey. Boards for it can still be seen cut into the cloister seats of English
cathedrals.

> Enter into his gates with thanksgiving, and into his courts with praise. — Psalm 100:4

![Nine Men's Morris](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install. It works with a mouse, a
keyboard or a touch screen.

You play white and go first.

1. **Placing.** Take turns putting your stones on empty points.
2. **Moving.** Once all are placed, slide one stone a turn along a line to the next
   empty point.
3. **Flying.** With only three stones left, you may move to any empty point.

Three of your stones along one line make a **mill**, and each mill you make takes one
black stone. A stone in a mill is safe while there are others to take.

A side with two stones left, or with no move, loses. The game is a draw if the same
position comes up three times, if 50 turns pass without a mill, or if placing fills the
board.

Some places use one of the game's other boards:

- **Six men's morris**: two squares and six stones each, with no flying.
- **Twelve men's morris**: twelve stones each, and mills along the corner lines too.

### Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Choose a point | Click it, or the arrow keys and **Enter** | Tap it |
| Take back a move | **U** or Undo | Undo |
| Hint | **H** or Hint | Hint |
| Start this game again | **R** or Restart | Restart |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

### The journey

- Win a place to go on to the next. The computer plays better in each one.
- You have three tries. Losing uses one; a draw does not.
- A win pays 100 points, 20 for each place number and 10 for each stone you have left,
  less 30 for each hint, undo or restart, but never under 50. Taking back a mill before
  you choose a stone is free.
- The five best scores are kept in your browser with the name you sign. See them with
  **High scores** on the menu.
- Your journey is saved after every turn. Close the page and continue later, or choose
  **End journey** on the menu to sign your score.
- Once you have reached a place you can start from it, with a score of 0.

### Tips

- The points where four lines meet give a stone the most room.
- Slide a stone out of a mill and back again to take another stone.
- One stone that opens one mill as it closes another is very hard to stop.

## Tests

From the repository root:

```powershell
npm install
npx playwright test NineMensMorris/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
