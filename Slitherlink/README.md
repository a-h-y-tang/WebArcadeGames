# Slitherlink

Draw a single closed loop around the grid so that every numbered cell touches
exactly that many loop segments.

Slitherlink — also called *Loop the Loop* or *Fences* — is a classic Japanese
logic puzzle. Every puzzle here has been checked to have exactly one solution,
so there is always a single right answer to work towards.

![Slitherlink](screenshot.png)

## Rules

- The loop runs along the **edges between dots**, horizontally and vertically.
- A number says **exactly how many of that cell's four sides** the loop uses.
  A `0` means the loop never touches that cell; a `3` means it wraps three sides.
- Cells without a number are unconstrained.
- When you are done there must be **one single closed loop** — no branches, no
  loose ends, and no second separate loop.

## How to play

- **Click or tap an edge** to draw a line. Again marks it ✗ ("not part of the
  loop"), and once more clears it.
- **Drag along the dots** to draw several lines at once. Slide back to take the
  last piece off. Dragging along a line that is already there rubs it out.
- **Right-click, or hold a finger on an edge,** to mark ✗ straight away.
- Numbers turn **green** when they are exactly right and **bold red** when they
  have too many lines. A dot where three lines meet turns red.
- **Hint** makes one mark and says why it must be right. If you have made a
  mistake, it rubs that out first.
- When the loop closes with every number right, the puzzle is solved.

### Controls

| Mouse / touch | Keyboard | Action |
|---|---|---|
| Click or tap an edge | **W A S D** from the ringed dot | Line → ✗ → empty |
| Drag along the dots | | Draw or rub out several |
| Right-click or hold | | Mark ✗ |
| | **Arrow keys** | Move the ringed dot |
| Undo | **Z**, **U** or **Ctrl+Z** | Take back the last mark, drag, hint or restart |
| Hint | **H** | One sure mark, with the reason |
| Restart | **R** | Empty the board (can be undone) |
| Next | **N** | Next level |
| Start / Next level | **Space** or **Enter** | Carry on from the panel |

## Levels

| | Level | Size (rows × columns) |
|---|---|---|
| 1 | First Steps | 4 × 4 |
| 2 | Garden Path | 5 × 5 |
| 3 | Stepping Stones | 6 × 5 |
| 4 | Hedgerow | 6 × 6 |
| 5 | Winding Lane | 7 × 6 |
| 6 | Millstream | 7 × 7 |
| 7 | Orchard Wall | 8 × 7 |
| 8 | Long Meadow | 8 × 8 |
| 9 | Switchback | 9 × 8 |
| 10 | Hill Fort | 9 × 9 |
| 11 | Old Town Walls | 10 × 9 |
| 12 | Labyrinth | 10 × 10 |

All are open from the start. Each needs more reasoning than the one before, and
none needs a blind guess.

## Scoring

Each edge you change is one move, and fewer is better. Your best for each level is
kept in your browser, along with ticks for solved levels and any half-done
boards. A solve that used a hint earns the tick but not a best.

## Tips

- Start with the `0`s. Every side of a `0` can be crossed off immediately, which
  usually pins down its neighbours.
- A `3` next to another `3` always has the edge between them drawn, plus the two
  outer edges.
- Remember that every dot must end up with either **zero or two** lines. If a dot
  already has two, cross off its other sides.

## Running

Open `index.html` in a browser — no build step required.

Tests:

```powershell
npx playwright test Slitherlink/tests/
```
