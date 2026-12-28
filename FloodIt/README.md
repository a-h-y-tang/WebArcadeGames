# Flood It

A single-player colour-flood puzzle over **twelve levels**. Recolour the flood
region — which starts at the **top-left corner** — until the whole board is one
colour, then do it again on a bigger board with a tighter budget.

![Flood It](screenshot.png)

## How to play

1. Press **Start Game** (or any colour key) to begin on level 1.
2. The top-left tile and every same-coloured tile connected to it form the
   **flood region**, outlined in white on the board.
3. Choose a colour. The whole region changes to that colour and swallows any
   neighbouring tiles that already had it, so the region grows.
4. Unify the board before the moves run out, and the next level begins.
5. Clear all twelve levels to finish the run.

Re-picking the colour the region already is does nothing and costs no move — its
swatch is dimmed to say so. Run out of moves and you only lose that level: the
retry deals a fresh board for the same level and your best level is kept.

## The twelve levels

| Level | Board | Colours | Moves | | Level | Board | Colours | Moves |
|---|---|---|---|---|---|---|---|---|
| 1 | 6 × 6 | 4 | 12 | | 7 | 12 × 12 | 6 | 27 |
| 2 | 8 × 8 | 4 | 14 | | 8 | 14 × 14 | 5 | 27 |
| 3 | 8 × 8 | 5 | 17 | | 9 | 14 × 14 | 6 | 31 |
| 4 | 10 × 10 | 5 | 20 | | 10 | 16 × 16 | 6 | 35 |
| 5 | 10 × 10 | 6 | 23 | | 11 | 18 × 18 | 6 | 38 |
| 6 | 12 × 12 | 5 | 24 | | 12 | 20 × 20 | 6 | 43 |

Every board is checked before you see it: if plain, unthoughtful play could not
clear it inside the budget, it is never dealt.

## Controls

| Action | Input |
|---|---|
| Play a colour | Click or tap a swatch, or press `1`–`6` |
| Play the colour of a tile | Click or tap that tile on the board |
| Next level / retry / start | The overlay button, `N`, `Enter`, or **Next** on a phone |
| New run from level 1 | `R`, or **New** on a phone |

## On a phone

The board is sized to the screen rather than scaled down to it: the tiles are
as large as will fit (12–64 px), the palette is exactly as wide as the board,
and tapping a tile plays its colour. On an iPhone 13 the board fills about 92 %
of the screen width at every level, with the page left at normal zoom.

## Scoring

Your **Best level** is the highest level you have ever cleared, saved in the
browser via `localStorage`. Finish a whole run and the last screen reports the
total moves it took.

## Running the tests

From the repository root:

```powershell
npx playwright test FloodIt/tests/
```

That runs both suites: the desktop tests and, in the `iphone` project, the
touch tests on an emulated phone.

## Files

- `index.html` — page structure, HUD, canvas, colour palette.
- `style.css` — dark arcade theme shared in spirit with the other games.
- `game.js` — the level ladder, board generation (seedable PRNG, solvability
  checked), flood logic, the responsive `fitBoard()`, input and rendering.
- `DESIGN.md` — deeper design notes, the difficulty curve, and assumptions.
