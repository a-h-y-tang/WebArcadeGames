# Sudoku

> Let all things be done decently and in order.
> — 1 Corinthians 14:40

The classic number puzzle. There are twelve puzzles in three grades, each with exactly
one answer that can be reached without guessing. A puzzle is laid out afresh every
time it is started, so it can be played again and again.

Open `index.html` in any browser. There is no build step and no server.

![Sudoku](screenshot.png)

## How to play

- **Every row, every column and every 3×3 box holds each number from 1 to 9 once.**
- White numbers are given and cannot be changed. Yours are blue.
- A number repeated in a row, column or box turns red with a !.
- **Notes** are small numbers for what a square might hold. They cost nothing. Writing
  a number rubs it out of the notes in its row, column and box.

| Mouse or touch | Key | Action |
|---|---|---|
| Click or tap a square | Arrows | choose a square |
| Number pad | `1` to `9` | write a number |
| Notes, then the number pad | `N`, or `Shift` and a number | write or rub out a note |
| Erase | `Backspace`, `Delete` or `0` | empty the square |
| Undo | `U` or `Ctrl`+`Z` | take back a move |
| Hint | `H` | fill one square and say why |
| Restart | `R` | clear the board, except numbers set by hints |
| Menu | `Esc` or `M` | leave the puzzle; its place is kept |

If something on the board is wrong, a hint takes that away instead.

## Scoring

| | Easy | Medium | Hard |
|---|---|---|---|
| Solving the puzzle | 1000 | 2000 | 3000 |
| Speed, falling evenly to nothing | up to 500, in 20 minutes | up to 1000, in 40 minutes | up to 1500, in 60 minutes |
| Each number written over the fewest needed | −10 | −10 | −10 |
| Each hint | −100 | −200 | −300 |

A puzzle never pays less than 0. The clock stops on the menu and while the page is
hidden. Every puzzle you have begun is saved after each move.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test Sudoku/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
