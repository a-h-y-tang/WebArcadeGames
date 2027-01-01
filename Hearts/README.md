# Hearts

Four-handed Hearts against three computer players. Every heart costs a point,
the queen of spades costs thirteen, and the player with the **fewest** points
when somebody reaches the finish wins.

![Hearts screenshot](screenshot.png)

## How to play

Open `index.html` in any browser, choose one of the twelve tables and press
**Begin**. Every table is open from the start. They differ in how well the
others play (Gentle, Club or Sharp) and in the finish: 50, 75 or 100 points.

1. Before most hands you pass three cards. Choose them, then press **Pass 3 cards**.
2. Whoever holds the two of clubs leads it. Follow the suit led if you can; cards
   you may not play are greyed out.
3. The highest card of the suit led takes the trick and leads the next.
4. Take as few points as you can, or take all 26 and **shoot the moon**.

| Input | Action |
|---|---|
| Click or tap a card | Play it, or choose it for the pass |
| `←` `→`, then `Enter` | The same from the keyboard |
| **Pass 3 cards** or `Space` | Send the three you have chosen |
| **Menu**, `M` or `Esc` | The menu; the game waits |
| `R` | New game; asks first |

## The rules used here

- The pass goes **left, right, across, then not at all**, and repeats.
- **No points on the first trick**, unless a player holds nothing else.
- **Hearts cannot be led** until one has been played, unless the leader holds
  only hearts. The queen of spades may be led at any time.
- Take all 26 points and the other three players score 26 each.
- Equal lowest scores share the win.

Nothing is staked or wagered.

## Score and saving

Your score is one point for every point the others finish above you. A win adds
50, and ten more for each table down the list. The **top five** are kept in your
browser with your name, under **High scores** on the menu.

The game saves itself after every card, so you can close the page and go on later.

## Tests

From the repository root:

```powershell
npx playwright test Hearts/tests/
```

`DESIGN.md` explains how the code works.
