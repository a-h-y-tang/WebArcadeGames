# Calcudoku

> So teach us to number our days, that we may apply our hearts unto wisdom.
> — Psalm 90:12

A quiet number puzzle with sums in it. There are twelve boards, from 4×4 to 6×6, each
with a verse about numbers or measures and each with exactly one answer.

Open `index.html` in any browser. There is no build step and no server.

![Calcudoku](screenshot.png)

## How to play

- **Every row and every column holds each number once**, from 1 to the size of the
  board.
- **The numbers in each outlined cage make the figure in its corner:**

| Clue | The cage |
|---|---|
| `6+` | adds up to 6 |
| `12×` | multiplies to 12 |
| `1−` | holds two numbers, one of them 1 more than the other |
| `2÷` | holds two numbers, one of them 2 times the other |
| `3` | is a single square, and holds 3 |

- A number may be repeated inside a cage, but never in a row or column.
- The line under the board says what the chosen cage asks.
- A square turns red with a ! when its number is repeated in a row or column, or its
  cage is full and does not make its figure.
- **Notes** are small numbers for what a square might hold. They cost nothing. Writing
  a number rubs it out of the notes in its row and column.

| Mouse or touch | Key | Action |
|---|---|---|
| Click or tap a square | Arrows | choose a square |
| Number pad | `1` to `6` | write a number |
| Notes, then the number pad | `N`, or `Shift` and a number | write or rub out a note |
| Erase | `Backspace`, `Delete` or `0` | empty the square |
| Undo | `U` or `Ctrl`+`Z` | take back a move |
| Hint | `H` | fill one square and say why |
| Restart | `R` | clear the board, except numbers set by hints |
| Menu | `Esc` or `M` | leave the board; the journey is kept |

## Scoring

| | Points |
|---|---|
| For each square | 50 |
| Care, for each square | 50 |
| Each number written over the fewest needed | −10, from care only |
| Each hint | −100, but a board never pays less than 0 |

Undo and Restart are free, but numbers already written still count. There is no clock
and no way to lose. If something on the board is wrong, a hint takes that away instead.

The journey is saved after every move. **End and keep score** on the menu finishes it
early. If there are numbers on the board, that and a new journey ask for a second
press. Any board you have reached can be the start of a new journey.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test Calcudoku/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
