# Pinball

Twelve pinball tables that follow Psalm 148 from the heavens down to the
children. Each has its own lamps, and together they make a picture of what is
called on to praise: the sun, a star, a snowflake, the hills, a cedar. Roll the
ball over every lamp to light the table and move on to the next.

## How to play

1. Send the ball up the lane on the right. No two launches are quite alike.
2. Keep it out of the gap between the flippers, and aim it at the dark lamps.
3. Light them all to clear the table. The next one comes with one more ball.

You start with three balls and can hold up to six. A ball lost within eight
seconds of its launch comes back, once.

| | Keyboard | Mouse | Touch |
|---|---|---|---|
| Launch | `Space`, `↑` or `Enter` | click | tap |
| Left flipper | `←`, `Z` or `A` | hold on the left half | hold the left side of the screen |
| Right flipper | `→`, `/`, `L` or `D` | hold on the right half | hold the right side of the screen |
| Pause | `P` or `Esc` | ❚❚ | ❚❚ |

A flipper strikes hardest while it is swinging, and hardest of all near its
tip. Hold it up to catch the ball, then let the ball roll and choose your shot.

## Scoring

| | Points |
|---|---|
| Bumper | 50 or 100, as marked |
| Sling above a flipper | 10 |
| Lamp | 250 |
| Table cleared | 1000 × its number |
| Each ball in hand after table 12 | 2000 |

The five best scores are kept in the browser with the players' names, under
**High scores** on the menu. Any table you have reached can be started from the
menu, and a game left half way can be continued, with the ball where it was.

## The twelve tables

| # | Table | The lamps show | Verse |
|---|---|---|---|
| 1 | The Heights | the arch of the sky | Psalm 148:1 |
| 2 | The Sun | the sun | Psalm 148:3 |
| 3 | The Moon | a crescent | Psalm 136:9 |
| 4 | Stars of Light | a star | Psalm 148:3 |
| 5 | Waters Above | waves | Psalm 148:4 |
| 6 | All Deeps | a great sea creature | Psalm 148:7 |
| 7 | Snow and Vapours | a snowflake | Psalm 148:8 |
| 8 | All Hills | two hills | Psalm 148:9 |
| 9 | All Cedars | a cedar | Psalm 148:9 |
| 10 | Beasts and All Cattle | a beast at pasture | Psalm 148:10 |
| 11 | Flying Fowl | birds on the wing | Psalm 104:12 |
| 12 | Kings and Children | a crown | Psalm 148:12-13 |

## Running and testing

Open `index.html` in a browser; there is nothing to build. From the repo root:

```
npx playwright test Pinball/tests/
```

See [DESIGN.md](DESIGN.md) for how it works.
