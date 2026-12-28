# Fruit of the Spirit

*"But the fruit of the Spirit is love, joy, peace, forbearance, kindness,
goodness, faithfulness, gentleness and self-control."* — Galatians 5:22-23

A fruit-swapping puzzle on an 8×8 board, for desktop and phone. Line up three or
more of the same fruit to gather them. There are **nine gardens** to tend, one named
for each fruit of the Spirit, and a **Harvest Chase** for the best score in 20 moves.

![The ninth garden](screenshot.png)

## How to play

- Swap two neighbouring fruit so that three or more of a kind line up, across or
  down. A swap that lines nothing up slides back and costs nothing.
- Fruit above drops into the gap and new fruit falls in. Anything that lines up as it
  lands is gathered too, as a **chain** worth more.
- Each garden shows what to gather above the board. Do it all before the moves run
  out and the next garden opens. If you run out, try the same garden again.
- **Weeds** are pulled by gathering fruit on top of them. Dark weeds need two pulls.
- In the gardens, **four or more in a row** gives a spare move.

| Garden | Moves | To do |
|---|---|---|
| 1 Love | 20 | 18 apples |
| 2 Joy | 18 | 20 oranges, 20 lemons |
| 3 Peace | 18 | 24 pears, 24 blueberries |
| 4 Forbearance | 20 | 20 weeds |
| 5 Kindness | 19 | 22 apples, 22 oranges, 22 pears |
| 6 Goodness | 24 | 20 lemons, 16 weeds |
| 7 Faithfulness | 24 | 20 blueberries, 20 grapes |
| 8 Gentleness | 28 | 16 pears, 16 weeds |
| 9 Self-Control | 30 | 18 apples, 18 grapes, 24 weeds |

## Controls

| Action | Mouse | Touch | Keyboard |
|---|---|---|---|
| Swap | Drag a fruit, or click two neighbours | Swipe a fruit, or tap two neighbours | Arrows to move, Space to pick up, arrow to swap |
| Hint (free) | **Hint** | **Hint** | H |
| Pause / choose a garden | **Gardens** | **Gardens** | Esc |
| Start / continue | the big button | the big button | Space or Enter |

## Scoring

Each fruit is worth **10 points × its place in the chain**. Finishing a garden pays
**50 points for each spare move**. The best score for every garden, and for the
Harvest Chase, is saved in the browser along with the gardens you have opened.

## Running the tests

From the repo root:

```powershell
npx playwright test FruitOfTheSpirit/tests/
```

## Files

- `index.html`, `style.css` — the page and its layout.
- `game.js` — rules, animation and drawing.
- `DESIGN.md` — how it works, bugs fixed, and assumptions.
