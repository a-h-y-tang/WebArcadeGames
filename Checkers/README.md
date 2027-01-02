# Checkers

The classic board game, also called draughts, against the computer at twelve tables
set out around a church.

> Use hospitality one to another without grudging. — 1 Peter 4:9

![Checkers](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install. It works with a mouse, a
keyboard or a touch screen.

You play red. You go first at odd tables, and Black at even ones.

- **Men** move one square diagonally forward.
- **Jump** a black piece next to you to take it, when the square beyond is empty. If you
  can jump you must, and you keep jumping as long as you can.
- **Kings**: a man that reaches the far row is crowned, and can then go backward too.
  Its turn ends there.

Take every black piece, or leave Black without a move, to win. The game is a draw if the
same position comes up three times, or after 40 moves each without a jump or a man
moved. These are the rules of American checkers.

### Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Choose a piece, then a square | Click them, or the arrow keys and **Enter** | Tap them |
| Take back a move | **U** or Undo | Undo |
| Hint | **H** or Hint | Hint |
| Start this game again | **R** or Restart | Restart |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

Green dots show where the chosen piece can go, smaller ones further along a jump. Click
any of them. If the jump forks, the game waits for you to choose the way.

### Twelve tables

- Win at a table to go on to the next. The computer plays better at each one.
- You have three tries. Losing uses one; a draw does not.
- A win pays 100 points, 20 for each table number and 10 for each piece you have left,
  less 30 for each hint, undo or restart, but never under 50. Going back part way
  through a jump is free.
- The five best scores are kept in your browser with the name you sign. See them with
  **High scores** on the menu.
- Your run is saved after every turn. Close the page and continue later, or choose
  **End run** on the menu to sign your score.
- Once you have reached a table you can start from it, with a score of 0.

### Tips

- Keep your men together. A man with another right behind it cannot be jumped that way.
- Leave men on your back row, and Black gets no kings.
- Give one man to take two: Black has to jump as well.
- When you are ahead, trade piece for piece.

## Tests

From the repository root:

```powershell
npm install
npx playwright test /Checkers/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
