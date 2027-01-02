# Hex

The classic game of joining two sides of a board of six-sided cells. Play the computer
in twelve crossings from the Bible, or a friend on the same screen.

> Thus saith the LORD, which maketh a way in the sea, and a path in the mighty
> waters. — Isaiah 43:16

![Hex](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install. It works with a mouse, a
keyboard or a touch screen.

Take turns putting a stone on any empty cell. **Red** wins with an unbroken chain from
the top to the bottom, **Blue** with one from left to right. A full board always has
exactly one winner, so there are no draws. Against the computer you are Red.

**The swap.** Going first is a big help. To keep it fair, the other side may answer the
very first stone by taking it instead of playing. The stone changes colour and is turned
over the board's long diagonal, where it is worth just as much to its new owner. In the
first three places Blue never does this.

### Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Play a stone | Click a cell, or the arrow keys and **Enter** | Tap a cell, then **Place stone** or the same cell again |
| Take the first stone | **S** or Swap | Swap |
| Take back your last move | **U** or Undo | Undo |
| Hint | **H** or Hint | Hint |
| Clear the board | **R** or Restart | Restart |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

Where cells are big enough for a finger, one tap plays. Where they are small, a tap only
marks a cell, and you can slide your finger to the right one first.

### The journey

- Win a place to go on to the next. Boards grow from 5 by 5 to the full 11 by 11, and
  Blue plays better. In three places Blue goes first, and you may swap.
- You have three tries. Each loss uses one.
- A win pays 100 points, 20 for each place number, and 3 for each stone you play fewer
  than three to a row. Each hint, undo or restart takes off 30. A win is never worth less
  than 50.
- The five best scores are kept in your browser with the name you sign. See them with
  **High scores** on the menu.
- Your journey is saved after every turn. Close the page and continue later, or choose
  **End journey** on the menu to sign your score.
- Once you have reached a place you can start from it, with a score of 0.

**Two players** on the menu opens the full board for two people. It is saved apart from
the journey and has no score.

### Tips

- Two stones with two empty cells between them are a *bridge*. If one cell is taken,
  play the other.
- To block a chain, stand a few cells ahead of it, not right next to it.
- The best block is also a step of your own.

## Tests

From the repository root:

```powershell
npm install
npx playwright test Hex/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
