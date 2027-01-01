# Golf Solitaire

> Let us run with patience the race that is set before us.
> — Hebrews 12:1

A quick game of patience. Clear seven columns of five cards onto one foundation, going up
or down a rank at a time. There are twelve chosen holes, from gentle to hard, and random
deals. Every one of them can be cleared.

Open `index.html` in any browser. There is no build step and no server.

![Golf Solitaire](screenshot.png)

## How to play

- The bottom card of any column can go on the foundation if it is **one rank higher or
  lower**. Suits do not matter. An ace does not go on a king, nor a king on an ace.
- Cards that go are ringed in gold.
- When none goes, or whenever you like, flip the next card of the **stock**.
- Clear all 35 cards to open the next hole. If you run out of moves you can take some
  back, start again, or finish there and keep your points.

| Key | Button | Action |
|---|---|---|
| `1` to `7` | the columns | play the bottom card of that column |
| `Space` or `Enter` | the stock | flip the next card |
| `U` or `Ctrl`+`Z` | Undo | take back the last move |
| `R` | Restart | deal the same cards again; Undo brings your game back |
| `H` | Hint | show the next move of a way to clear the hole, or say there is none left |
| `N` | Random deal, on the menu | deal a new game, asking first if one is in hand |
| `Esc` or `M` | Menu | leave the table; the game is kept |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Cards played without a flip between them | 10, then 20, then 30, and so on |
| Clearing the columns | 500 |
| One of the twelve holes, cleared | 100 times its number |
| A random deal, cleared | 500 |
| Each card left in the stock, once cleared | 50 |
| Each undo | −20 |
| Each hint | −50 |

A cleared hole never pays less than 100. The best five scores are kept in the browser with
the names you give them. Open them with **High scores** on the menu. The game is saved
after every move, so you can close the page and go on later.

## Tests

```powershell
npx playwright test GolfSolitaire/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
