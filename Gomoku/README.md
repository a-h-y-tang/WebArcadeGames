# Gomoku

The old board game of five in a row, against the computer in twelve places from the
life of David.

> And he took his staff in his hand, and chose him five smooth stones out of the
> brook. — 1 Samuel 17:40

![Gomoku](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install. It works with a mouse, a
keyboard or a touch screen.

You play black and the computer plays white. Take turns putting a stone on any empty
point. The first to get **five in an unbroken row** wins: across, down or on a slant.
More than five wins too. If neither side has room left for five, the game is a draw.

### Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Play a stone | Click a point, or the arrow keys and **Enter** | Tap a point, then **Place stone** or the same point again |
| Take back your last stone | **U** or Undo | Undo |
| Hint | **H** or Hint | Hint |
| Clear the board | **R** or Restart | Restart |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

On a phone the points are close together, so a tap only marks one, and you can slide
your finger to the right point first. On a tablet, where there is more room, one tap
plays.

### The journey

- Win a place to go on to the next. The places get harder along the way. Some use a
  smaller board of 11 or 13 lines, and in some White plays first.
- You have three tries. Losing uses one; a draw does not.
- A win pays 100 points, 20 for each place number, and 3 for each stone you play fewer
  than 40. Each hint, undo or restart takes off 30. A win is never worth less than 50.
- The five best scores are kept in your browser with the name you sign. See them with
  **High scores** on the menu.
- Your journey is saved after every turn. Close the page and continue later, or choose
  **End journey** on the menu to sign your score.
- Once you have reached a place you can start from it, with a score of 0.

### Tips

- Three in a row with both ends open must be answered at once.
- Four in a row with one gap in it is still a four.
- Make two threats with one stone: only one can be blocked.

## Tests

From the repository root:

```powershell
npm install
npx playwright test Gomoku/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
