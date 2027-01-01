# Knit Together

*"That their hearts might be comforted, being knit together in love."* — Colossians 2:2

Tie cords between the houses. Give each house as many cords as its number, and
join them all into one. It is the logic puzzle known as Hashi, or Bridges.

![Knit Together](screenshot.png)

## Rules

- Cords run straight, across or down, between two houses that face each other.
- Two houses can share up to two cords. From board nine on, three.
- Cords cannot cross each other or pass through a house.
- When you finish, every house has exactly its number of cords, and you can walk
  along cords from any house to any other.

Each board has exactly one answer, so it can always be reasoned out.

## How to play

| | Mouse | Phone | Keyboard |
|---|---|---|---|
| Tie a cord | Click a house and then the one it faces, drag from one to the other, or click between them | The same, by touch | Arrows to walk, `Space` to hold a house, an arrow to tie |
| Clear the cords | Once two houses share all they can, tie again | The same | The same |
| Take one cord off | Right-click it | | |
| Take back a move | Undo | Undo | `U` |
| Hint | Hint | Hint | `H` |
| Clear the board | Reset | Reset | `R` |
| Next board, once solved | Next board | Next board | `N` or Enter |
| Menu | Menu | Menu | `Esc` |

A house with all its cords turns gold with a tick on its roof. One with too many
turns red with a cross. A hint shows where a cord belongs and why.

## A journey

**Set out** walks through all twelve boards for a score. Each board is worth 100
points, less 2 for every move over **par** (the number of cords in the answer) and
20 for every hint, but never under 10. Undo and Reset put the cords back, but the
moves stay counted.

The best five journeys are kept with the names you give them, under **High scores**
on the title screen. Equal points go to the quicker journey. A journey is saved as
you play: close the page and continue later, or end it early and keep the points.

**Boards** plays any board you have reached by itself, without a score.

## Boards

| # | Name | Size | Houses | Par | |
|---|---|---|---|---|---|
| 1 | Of One Heart | 5 × 5 | 4 | 4 | Acts 4:32 |
| 2 | Dwelling Together | 5 × 5 | 6 | 8 | Psalm 133:1 |
| 3 | House to House | 6 × 6 | 8 | 11 | Acts 2:46 |
| 4 | Two Are Better | 6 × 6 | 10 | 12 | Ecclesiastes 4:9 |
| 5 | Love One Another | 7 × 7 | 12 | 13 | John 13:34 |
| 6 | Burdens Shared | 7 × 7 | 14 | 17 | Galatians 6:2 |
| 7 | The Bond of Peace | 8 × 8 | 16 | 18 | Ephesians 4:3 |
| 8 | Many Members | 8 × 8 | 18 | 22 | Romans 12:5 |
| 9 | A Threefold Cord | 7 × 7 | 12 | 15 | Ecclesiastes 4:12 |
| 10 | Every Joint | 8 × 8 | 16 | 25 | Ephesians 4:16 |
| 11 | That They May Be One | 9 × 9 | 20 | 32 | John 17:21 |
| 12 | Knit Together | 9 × 9 | 24 | 45 | Colossians 2:2 |

Verses are from the King James Version.

## Running it

Open `index.html` in any browser. To run the tests, from the repository root:

```powershell
npx playwright test Hashi/tests/
```
