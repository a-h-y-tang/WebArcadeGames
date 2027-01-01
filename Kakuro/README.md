# Kakuro

> Behold, this have I found, saith the preacher, counting one by one, to find out the
> account.
> — Ecclesiastes 7:27

A crossword made of sums. There are twelve boards, from 5×5 to 8×8, each with a Bible
verse and each with exactly one answer.

Open `index.html` in any browser. There is no build step and no server.

![Kakuro](screenshot.png)

## How to play

- Fill every white square with a number from 1 to 9.
- **Each run of white squares, across or down, adds up to the sum in the black cell
  before it.** A sum above the slant is for the run to its right, and a sum below the
  slant is for the run beneath.
- **No number comes twice in one run.**
- A square turns green when both of its runs are full and right. A run turns red as soon
  as it repeats a number, goes over its sum, or is full and does not make it.
- The line under the board says what the two runs of the chosen square still need.
- **Notes** are small numbers for what a square might hold. They cost nothing. Writing a
  number rubs it out of the notes in its runs. (`Shift` and a number does not make a note
  on keyboards that need `Shift` for the numbers themselves; use `N` there.)

| Mouse or touch | Key | Action |
|---|---|---|
| Click or tap a white square | Arrows | choose a square |
| Number pad | `1` to `9` | write a number |
| Notes, then the number pad | `N`, or `Shift` and a number | write or rub out a note |
| Erase | `Backspace`, `Delete` or `0` | empty the square |
| Undo | `U` or `Ctrl`+`Z` | take back a move |
| Hint | `H` | fill one square and say why |
| Restart | `R` | clear the board, except numbers set by hints |
| Menu | `Esc` or `M` | leave the board; the journey is kept |

## Scoring

| | Points |
|---|---|
| For each white square | 50 |
| Care, for each white square | 50 |
| Each number written over the fewest needed | −10, from care only |
| Each hint | −100, but a board never pays less than 0 |

Undo and Restart are free, but numbers already written still count. If something on the
board is wrong, a hint takes that away instead of filling a square.

The clock does not change the score. Your fastest time for each board, without hints, is
shown beside the board's name on the menu.

The journey is saved as you play. **End and keep score** on the menu finishes it early.
The first three boards are open from the start, and finishing a board opens the next. Any
open board can be the start of a new journey.

The best five scores are kept in the browser with the names you give them. Open them with
**High scores** on the menu.

## Tests

```powershell
npx playwright test Kakuro/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
