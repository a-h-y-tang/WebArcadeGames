# The Little Foxes

*"Take us the foxes, the little foxes, that spoil the vines: for our vines have
tender grapes."* — Song of Solomon 2:15 (KJV)

The classic board game **Fox and Hounds**, set in a vineyard. Four hounds guard
the vines and try to close the fox in; the fox tries to get past them. Nobody is
ever captured. Play both sides over twelve nights, or a free game against the
computer or a friend.

![The Little Foxes](screenshot.png)

## How to play

- Pieces step **one square diagonally** along the earth paths, onto an empty
  square. The fox moves first.
- **Hounds only step forward**, down the board. **The fox steps any way.**
- **The hounds win** when the fox has no move.
- **The fox wins** once it is level with the last hound or past it, because no
  hound can get in front of it again.
- If the hounds have no move, they miss a turn.

Tap or click a hound, then a marked square. The fox is always picked up for you,
so it moves with one tap.

## The twelve nights

Each night starts from a set position that your side can always win. Winning one
opens the next.

- **Three stars** for no help, **two** for one or two hints or undos, **one** for
  more.
- **If you lose**, the game tells you which move let the win go and offers to
  take you back to it. That counts as one help.

## Free game

Choose the hounds, the fox or two players, and a gentle, steady or perfect
computer. From the opening the hounds can always win, so a perfect pack cannot
be beaten.

## Keyboard

| Key | Action |
|---|---|
| **Arrows**, **Enter** or **Space** | Move the cursor, choose a square |
| **U** | Undo |
| **H** | Hint |
| **R** | Restart |
| **M** | List of nights (**Esc** closes it) |

## Playing

Open `index.html` in a browser. There is no build step. Progress is saved in the
browser.

## Tests

From the repository root:

```powershell
npx playwright test FoxAndHounds/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
