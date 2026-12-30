# Four Anchors

Take turns dropping anchors into the sea, and be first to get four in a line: across, up
or slanting. You follow Paul's voyage to Rome through twelve places in Acts 27, against a
computer that plays better as you go, or play a friend on the same screen.

> Then fearing lest we should have fallen upon rocks, they cast four anchors out of the
> stern, and wished for the day. (Acts 27:29)

Open `index.html` in any browser. There is nothing to build or install.

## How to play

- You are **Red**. An anchor sinks to the lowest free place in its column.
- Four in a line wins. If the sea fills first, it is a draw.
- Rocks lie on the sea bed at some places. They belong to nobody, and anchors rest on them.
- Yellow casts first at some places.

| Action | Mouse or touch | Keys |
|---|---|---|
| Cast | Click or tap a column. Slide before letting go to change column, or off the board to cancel | `1`–`7`, or `←` `→` then `Enter`, `Space` or `↓` |
| Undo, hint, restart | Buttons | `U`, `H`, `R` |
| Menu, back | Menu button | `M`, `Esc` |

## The voyage and the score

- A win scores 100, plus 20 for each place reached so far, plus 2 for each place left free
  on the board. Each hint, undo or restart costs 30, but a win is never worth less than 50.
- A loss takes one of your three tries. A draw costs nothing and is played again.
- The voyage is saved after every move. You can start a new one from any place you have reached.
- The best five scores are kept in this browser, with your name. See **High scores** on the menu.
- Two player games do not count towards any of this.

The code is explained in [DESIGN.md](DESIGN.md). Run the tests from the repository root
with `npx playwright test ConnectFour/`.
