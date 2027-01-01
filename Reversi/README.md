# Two Great Lights

*"And God made two great lights; the greater light to rule the day, and the lesser
light to rule the night."* Genesis 1:16

Reversi, with a sun on one side of every disc and a moon on the other. Win under
twelve skies, each named for a verse about the sun, the moon or the light.

![Two Great Lights](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to build.

1. You play the suns and move first. Squares you may play are marked with a dot.
2. Catch one or more moons in a straight line between the sun you play and another
   of yours, and they all turn over. The moon does the same to you.
3. A side that cannot play misses its turn. When neither can, the side with more
   discs wins.
4. Clouds are not part of the board: nothing is played on one or turned across one.

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Play | Click a marked square, or the arrow keys and **Enter** | Tap a marked square |
| Take back a move | **U** or Undo | Undo |
| Hint | **H** or Hint | Hint |
| Start this game again | **R** or Restart | Restart |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

### The journey

- Win a sky to go on to the next. The moon plays better in each one.
- You have three tries. Losing uses one; a draw does not.
- A win pays 100 points, 20 for each sky number and 10 for each disc you are ahead,
  less 30 for each hint, undo or restart, but never under 50.
- The five best scores are kept in your browser with the name you sign. See them with
  **High scores** on the menu.
- Your journey is saved after every move. Close the page and continue later, or
  choose **End journey** on the menu to sign your score.
- Once you have reached a sky you can start from it, with a score of 0.

**Two players** is a plain game for two people sharing a screen.

### Tips

- A disc in a corner can never be turned. Neither can one that clouds close in on
  every line.
- Keep off the squares next to an empty corner.
- Having fewer discs in the middle of the game is often good: it leaves you more moves.

## Tests

From the repository root:

```powershell
npm install
npx playwright test Reversi/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
