# Chain Reaction

Plant flowers until a plot is full. It bursts, and its flowers take over the plots
around it, which may burst in turn. Play the computer in twelve fields, or a friend at
the same screen.

> Consider the lilies of the field, how they grow. — Matthew 6:28

![Chain Reaction](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install. It works with a mouse, a
keyboard or a touch screen.

You are red and go first. Each turn, plant one flower in an empty plot or one of your
own.

- The dots in a plot show how many flowers it needs: one for each plot beside it. That
  is **2** in a corner, **3** on an edge and **4** in the middle, and fewer beside
  water, trees, grass or stones.
- When a plot has them all it **bursts**. One flower goes into each plot beside it, and
  any flowers already there become yours.
- Take every blue flower and you win.

A lighter brown plot is one flower away from bursting.

### Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Plant a flower | Click a plot, or the arrow keys and **Enter** | Tap a plot |
| Take back a turn | **U** or Undo | Undo |
| Hint | **H** or Hint | Hint |
| Start this field again | **R** or Restart | Restart |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

### The journey

- Win a field to go on to the next. Blue plays better as you go on.
- You have three tries. Losing uses one.
- A win pays 100 points, 20 for each field number and 5 for each turn fewer than the
  field has plots, less 30 for each hint, undo or restart, but never under 50.
- The five best scores are kept in your browser with the name you sign. See them with
  **High scores** on the menu.
- Your journey is saved after every turn. Close the page and continue later, or choose
  **End journey** on the menu to sign your score.
- Once you have reached a field you can start from it, with a score of 0.

### Two players

**Two players** on the menu is a game for two at one screen, red against blue. Undo and
hints are free, and it is saved apart from your journey.

### Tips

- Corners fill quickly and are hard to take.
- Do not plant beside a blue plot that is ready to burst, unless yours will burst first.
- A row of plots that are all ready will burst one after another.

## Tests

From the repository root:

```powershell
npm install
npx playwright test ChainReaction/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
