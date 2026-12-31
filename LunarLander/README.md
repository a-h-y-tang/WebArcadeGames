# Stork in the Heaven

> Yea, the stork in the heaven knoweth her appointed times.
> — Jeremiah 8:7

Every spring the storks fly north over the land of the Bible. Bring one home, from the
palms of Elim to the fir trees of Lebanon, where Psalm 104:17 says she has her house.
There are twelve places on the way, each with its own nests and its own verse.

The places are real. Their layouts, and the nests, are made up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Stork in the Heaven](screenshot.png)

## How to play

The stork is always falling. **Beating her wings** lifts her and pushes her the way she
**leans**, but it uses her strength, and with none left she can only fall.

Bring her down on a nest. It counts if, as her feet touch it, the three figures at the
top all show ✓:

| Figure | At most |
|---|---|
| Down | 60 |
| Across | 30 |
| Lean | 14° |

You have three tries for the whole game. A bad landing, or touching rock, a tree or the
ground, uses one. She is not hurt, and starts the same place again with all her strength.

Look out for:

- **Wind**, shown by white streaks and leaves. Lean into it to stay where you are.
- **Gusts**, which blow one way and then the other.
- **Warm air**, the pale columns with rising lines. It bears some of her weight.

Later places pull her down harder, and most of their nests are narrower.

## Controls

| Key | Touch | Action |
|---|---|---|
| `←` `→` or `A` `D` | ◀ ▶ | lean |
| `↑`, `W` or `Space` | Beat wings | beat her wings |
| `P` | ❚❚ | pause |
| `Space` or `Enter` | the button on the card | start, or go on |
| `R` | | when play has stopped: a new game from this place |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| For a landing | Points |
|---|---|
| The place | 60 for the first, and 10 more for each after it |
| Strength left | up to 50 |
| A soft landing | up to 50 |

A nest marked **×2** or **×3** multiplies all of that. It is smaller, or harder to
reach. When she is home in Lebanon, each try left is worth 100.

Any place you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test LunarLander/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
