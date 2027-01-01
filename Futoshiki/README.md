# Futoshiki

> He will bless them that fear the LORD, both small and great.
> — Psalm 115:13

A quiet number puzzle about the smaller and the greater. There are twelve boards,
from 5×5 to 7×7, each with a verse about small and great things and each with exactly
one answer.

Open `index.html` in any browser. There is no build step and no server.

![Futoshiki](screenshot.png)

## How to play

- **Every row and every column holds each number once**, from 1 to the size of the
  board.
- **A sign between two squares points at the smaller number.**
- Gold squares are given and cannot be changed.
- A square turns red with a ! when its number is repeated in a row or column, or a
  sign beside it is not true.
- **Notes** are small numbers for what a square might hold. They cost nothing. Writing
  a number rubs it out of the notes in its row and column.

| Mouse or touch | Key | Action |
|---|---|---|
| Click or tap a square | Arrows | choose a square |
| Number pad | `1` to `7` | write a number |
| Notes, then the number pad | `N`, or `Shift` and a number | write or rub out a note |
| Erase | `Backspace`, `Delete` or `0` | empty the square |
| Undo | `U` or `Ctrl`+`Z` | take back a move |
| Hint | `H` | fill one square and say why |
| Restart | `R` | clear the board, except numbers set by hints |
| Menu | `Esc` or `M` | leave the board; the journey is kept |

## Scoring

| | Points |
|---|---|
| For each square that was empty | 50 |
| Care, for each such square | 50 |
| Each number written over the fewest needed | −10, from care only |
| Each hint | −100, but a board never pays less than 0 |

Undo and Restart are free, but numbers already written still count. There is no clock
and no way to lose. If something on the board is wrong, a hint takes that away instead.

The journey is saved after every move. **End and keep score** on the menu finishes it
early. Any board you have reached can be the start of a new journey.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test Futoshiki/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
