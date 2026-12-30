# Uzziah's Engines

> And he made in Jerusalem engines, invented by cunning men, to be on the towers and upon
> the bulwarks, to shoot arrows and great stones withal.
> — 2 Chronicles 26:15

King Uzziah's builders have made two engines that throw great stones, and the crews hold a
friendly trial. Take turns: knock down the other crew's three painted marks before they
knock down yours. There are twelve trials, each at a place from 2 Chronicles 26 with its
verse from the King James Version.

Open `index.html` in any browser. There is no build step and no server.

![Uzziah's Engines](screenshot.png)

## How to play

- Set the **angle** and the **power**, then shoot. You are the blue crew, on the left.
- The path of your last stone stays on the board. Use it to better the next one.
- The flags and the **Wind** figure show the wind. → helps your stone along, ← holds it back.
- Miss or hit, the other crew shoots next. Lose all three marks and the game is over.

| New | From | What to know |
|---|---|---|
| Wind | trial 2 | It holds for the whole trial. |
| Walls | trial 5 | Shoot high to clear them. |
| Changing wind | trial 9 | It changes each time your turn comes round. |

## Controls

| Key | Touch or mouse | Action |
|---|---|---|
| `↑` `↓` or `W` `S` | ▲ ▼ | angle |
| `←` `→` or `A` `D` | ◀ ▶ | power |
| | drag back on the board, like a sling | angle and power together |
| `Space` | Shoot, or a mouse click on the board | shoot |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

Everything is multiplied by the trial's number.

| | Points |
|---|---|
| A mark knocked down | 50 |
| A trial won | 100 |
| Each of your marks still standing then | 50 |
| Each stone fewer than ten | 10 |

Any trial you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test ArtilleryDuel/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
