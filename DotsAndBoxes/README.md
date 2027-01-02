# Dots and Boxes

The pencil and paper game. Take turns to draw a line between two dots. Close a box and
it is yours, and you go again. Play the computer in twelve fields, or a friend at the
same screen.

> Let there be no strife, I pray thee, between me and thee. — Genesis 13:8

![Dots and Boxes](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install. It works with a mouse, a
keyboard or a touch screen.

You are blue and go first. Each turn, draw one line between two dots that are side by
side, going across or up and down.

- Draw the **fourth side** of a box and it is yours, whoever drew the other three. A
  sheep moves into each of your boxes and an ox into each of red's.
- After closing a box you **must go again**.
- When every box is closed, whoever has more wins the field.

### Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Draw a line | Click by it, or the arrow keys and **Enter** | Tap by it, or press, slide to it and lift |
| Draw nothing after all | Move off the field before letting go | Slide off the field before lifting |
| Take back a line | **U** or Undo | Undo |
| Hint | **H** or Hint | Hint |
| Start this field again | **R** or Restart | Restart |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

### The journey

- Win a field to go on to the next. Red plays better as you go on.
- You have three tries. Losing uses one.
- A win pays 100 points, 20 for each field number and 5 for each box you are ahead,
  less 30 for each hint, undo or restart, but never under 50.
- The five best scores are kept in your browser with the name you sign. See them with
  **High scores** on the menu.
- Your journey is saved after every line. Close the page and continue later, or choose
  **End journey** on the menu to sign your score.
- Once you have reached a field you can start from it, with a score of 0.

### Two players

**Two players** on the menu is a game for two at one screen, blue against red, on a
board of four boxes by four. Undo and hints are free, and it is saved apart from your
journey.

### Tips

- Do not draw the third side of a box while another line will do. It gives the box away.
- Sooner or later every line gives something away. Give away the fewest boxes you can.
- When you are taking a long row, think about leaving its last two boxes. The other side
  takes them, and must then open the next row for you.

## Tests

From the repository root:

```powershell
npm install
npx playwright test DotsAndBoxes/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
