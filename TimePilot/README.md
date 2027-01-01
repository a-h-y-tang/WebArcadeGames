# Honey out of the Rock

> With honey out of the rock should I have satisfied thee.
> — Psalm 81:16

Fly a honeybee over twelve meadows of the land that "floweth with milk and honey". The
bee never stops flying: turn it, and the whole world turns. Throw pollen to send the
wasps away, and bring the lost young bees home.

![Honey out of the Rock](screenshot.png)

## How to play

Open `index.html` in a browser, or play it from the [game browser](../game-browser/).

| | Keyboard and mouse | Phone |
|---|---|---|
| Turn | `←` `→`, or `A` `D` | ◀ ▶, or hold a finger on the meadow where the bee should go |
| Throw pollen | `Space`, or the mouse button | Pollen; a finger on the meadow throws it too |
| Pause | `P` | ❚❚ |

- **Send enough foes away** and the bees fly on to the next meadow.
- **Foes turn more slowly than you, and fly a little slower.** They overshoot and have to
  come round again. They blow gusts when they have you in front of them.
- **Young bees** in a white ring are lost. Fly to one and it follows you home. There are ten
  to find in each meadow.
- Arrows at the edge point to what is out of sight: red for foes, white for young bees.
- A gust or a bump costs you a bee. You have three, and one more at the fifth and ninth
  meadows.

## Points

| | |
|---|---|
| Wasp | 100 |
| Hornet | 200 |
| Robber fly | 300 |
| Dragonfly | 400 |
| Bee-eater | 500 |
| Young bee brought home | 1000 |

Once you have reached a meadow you can start from it. The top five scores are kept in your
browser with your name. **High scores** on the menu shows them.

This game used to be called Time Pilot. See [DESIGN.md](DESIGN.md) for how it works.

## Tests

```
npx playwright test TimePilot/
```
