# Nonogram

A picture-logic puzzle. Use the number clues along each row and column to work out
which cells are filled, and reveal the hidden picture.

Twelve pictures, in order from a five-square lamp to a fifteen-square rainbow, each
drawn from Scripture and shown with its verse once you solve it.

> "Your word is a lamp to my feet and a light to my path." — Psalm 119:105

## How to play

Each **row clue** and **column clue** lists the lengths, in order, of the runs of
filled cells in that line. For example a clue of `4 2` means: somewhere in the line
there are four filled cells in a row, then (after at least one gap) two more in a
row — in that order.

1. Press **Start**.
2. **Left-click** a cell to fill it (you think it's part of the picture), or **tap**
   it on a phone.
3. **Drag** with the button held to paint a whole run in one stroke.
4. **Right-click** a cell to mark it with an ✕ (you've ruled it out) — on a phone,
   touch and hold. Marks are just a memory aid; they don't affect winning.
5. Deduce the whole picture. You win when every row and column matches its clue.

The **Mistakes** counter shows how many currently-filled cells are wrong — a handy
hint that you've mis-deduced somewhere. Nothing punishes a mistake; you simply
can't win until every filled cell is correct.

Every picture has exactly one solution, so no step ever needs a guess.

## The twelve pictures

| # | Picture | Size | Verse |
|---|---|---|---|
| 1 | Lamp | 5 × 5 | Psalm 119:105 |
| 2 | Cross | 5 × 5 | 1 Corinthians 1:18 |
| 3 | Star | 5 × 5 | Matthew 2:10 |
| 4 | Fish | 10 × 10 | Matthew 4:19 |
| 5 | Dove | 10 × 10 | Genesis 8:11 |
| 6 | New Heart | 10 × 10 | Ezekiel 36:26 |
| 7 | Crown | 10 × 10 | 2 Timothy 4:8 |
| 8 | Harp | 10 × 10 | Psalm 33:2 |
| 9 | Lost Sheep | 10 × 10 | Luke 15:4 |
| 10 | Anchor | 10 × 10 | Hebrews 6:19 |
| 11 | The Ark | 15 × 15 | Genesis 6:14 |
| 12 | Rainbow | 15 × 15 | Genesis 9:13 |

Use the **Picture** list to jump to any of them. Solved pictures are ticked, and the
ticks are remembered by your browser.

## Controls

| Action | Input |
|---|---|
| Fill a cell | Left-click or tap, or **F** / **Space** on the cursor |
| Paint a run | Hold the left button and drag |
| Mark a cell (✕) | Right-click, touch and hold, or **X** on the cursor |
| Move the cursor | **Arrow keys** / **WASD** |
| Reset the puzzle | **R** or the Reset button |
| Next picture | **N** or the Next button |
| Previous picture | **P** or the Previous button |

## On a phone

The board is sized to the screen every time the window changes or a new picture is
loaded, so all twelve fit without pinching or scrolling sideways — a 15 × 15 picture
just gets smaller squares than a 5 × 5.

## Files

- `index.html` — page shell, canvas, HUD, picker and overlay.
- `style.css` — presentation.
- `game.js` — puzzles, clue derivation, the solver check, layout, rendering and
  input. See [`DESIGN.md`](DESIGN.md) for the rules and the `window.game` API used
  by the tests.
- `tests/nonogram.spec.js` — the desktop Playwright suite.
- `tests/nonogram.touch.spec.js` — the phone suite.
- `tests/clue-solver.js` — a counting solver the tests use to prove every picture
  has exactly one solution.

## Running the tests

From the repository root:

```powershell
npx playwright test Nonogram/tests/
```
