# Breastplate Gems

*"Then mount four rows of precious stones on it."* — Exodus 28:17

A match-three puzzle set with the precious stones of the high priest's
breastplate. Each of the twelve stages sets one stone, in the order Exodus
28:17-20 lists them: carnelian, chrysolite, beryl; turquoise, lapis lazuli,
emerald; jacinth, agate, amethyst; topaz, onyx, jasper.

![Breastplate Gems](screenshot.png)

## How to Play

Open `index.html` in any modern browser, on a computer, tablet or phone. There is
no build step and nothing to install.

| Computer | Phone | Action |
|---|---|---|
| Click a gem, then a neighbour | Tap a gem, then a neighbour | Swap the two |
| Drag a gem | Swipe a gem | Swap it that way |
| Arrow keys, then Space / Enter | | Move the cursor; choose a gem |
| `H` or **Hint** | **Hint** | Point out a good swap (free) |
| `Esc` or **Menu** | **Menu** | Pause, restart or pick a stage |

Line up **three or more** of the same stone, across or down. They clear, the
stones above fall, and new ones drop in. A swap that makes no line springs back
and costs nothing.

**Goals.** The row above the board shows what is left to do before the moves run out:

- **a stone and a number:** clear that many of it;
- **a gold square and a number:** clear a line over each gold setting. A bright,
  double-edged one needs two;
- **points:** reach that score.

**Lines of four or more** do not cost a move.

**Chains.** When falling stones make another line, it clears by itself and each
stone is worth more: `10 × step` points. Spare moves are worth 50 points each
when you finish a stage.

**Stages.** Finishing a stage sets its stone and opens the next. Out of moves?
Try it again; nothing is lost. Choose any stone already set to play it again.

**Free Play** is the original game: 25 moves, no goals, the highest score you can.

Progress and best scores are saved in the browser.

See [DESIGN.md](DESIGN.md) for how the code works.
