# Hitori

**Hitori** is a Nikoli logic puzzle (from the makers of Sudoku). You are given a
grid of numbers and shade out cells until the whole board obeys three rules.
There are twelve puzzles, from 5×5 to 10×10. Each has exactly one answer, and
none needs a guess.

## The rules

1. **No number repeats in any row or column** among the white cells.
2. **No two shaded cells touch** side to side (corners are fine).
3. **All white cells stay joined** in a single group.

## How to play

| Action | Mouse | Touch | Keyboard |
|---|---|---|---|
| Shade / clear a cell | Click | Tap | Arrows, then Space or Enter |
| Circle a cell that must stay white | Right-click | Hold | X |
| Circle with plain clicks or taps | **Circle** button | **Circle** button | |
| Undo | **Undo** | **Undo** | U or Ctrl+Z |
| Hint | **Hint** | **Hint** | H |
| Clear the board | **Reset** | **Reset** | R |
| Change puzzle | ◀ ▶ | ◀ ▶ | |

- A **red number** still repeats in its row or column. Shaded cells ringed in
  **red** are touching. **Blue** cells are cut off from the rest.
- **Hint** makes one mark for you and says why it must be right. If you have made
  a mistake, it clears that first.
- Circles are only notes. You do not need them to finish.
- Every puzzle is open from the start. Your marks and ticks are saved in the
  browser.

## Running

Open `index.html` directly in any browser — no build step or server needed.

Tests live in `tests/` and run with Playwright from the repo root:

```powershell
npx playwright test Hitori/tests/
```

See [DESIGN.md](DESIGN.md) for how the solver and puzzles are built.
