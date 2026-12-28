# Down in a Basket

> Then the disciples took him by night, and let him down by the wall in a basket.
> — Acts 9:25

Friends of Paul carry his scrolls from city to city, past the night watch. Take
every scroll in the tower, ride the baskets down the wall, and leave by the gate
before dawn. Twelve cities, from Damascus to Rome, each with its own tower and a
verse from Acts or the letters.

The scrolls, towers and guards are made up for the game; the cities are ones Paul
went to.

Open `index.html` in any browser. There is no build step and no server.

![Down in a Basket](screenshot.png)

## How to play

You start on top of the wall. Scrolls are in the **lit rooms**: walk in and the
scroll is yours. Guards come out of the **barred rooms**. When you have every
scroll, the **gate** at the foot of the wall opens, on the left.

There are no stairs. Stand in a shaft and hold up or down: the basket comes to
you, and the same key then works it. Left or right steps out; between floors the
basket first comes level with the nearest one. No basket goes everywhere, so look
for the next rope. The bar on the right edge shows where the scrolls, the baskets
and you are.

Guards throw nets. A net that lands sends you back to the top, but you keep your
scrolls. You throw sacks of flour, and a guard who gets one gives up. He gives up,
too, when a moving basket sweeps him up, for three times the points.

| Guard | From | What to know |
|---|---|---|
| Watchman, red | Damascus | Lifts his arm, with a **!**, just before he throws. Crouch: nets fly over you. |
| Runner, orange | Tarsus | Throws nothing and runs right at you. |
| Shield bearer, purple | Philippi | His shield stops a sack thrown from a crouch. Stand up to throw, or use a basket. |

## Controls

| Key | Touch | Action |
|---|---|---|
| `←` `→` or `A` `D` | ◀ ▶ | walk; step out of a basket |
| `↑` `↓` or `W` `S` | ▲ ▼ | call the basket and work it |
| `↓` or `S` | ▼ | crouch, when not in a shaft |
| `Space`, `Enter`, `Z` or `X` | Throw | throw a sack |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A scroll | 500 |
| A guard, with a sack | 100 |
| A guard, with a basket | 300 |
| Leaving by the gate | 1000 |
| Each second left of the three-minute night | 5 |

Only the first twelve guards in a city pay. You have three lives, and gain one
after the fourth and eighth cities. Any city you have reached can be started from
the menu.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test SkyscraperSpy/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
