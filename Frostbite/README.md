# Cedars to Joppa

> My servants shall bring them down from Lebanon unto the sea: and I will convey them
> by sea in floats unto the place that thou shalt appoint me.
> — 1 Kings 5:9

Hiram king of Tyre has sent cedar and fir for the house of the LORD, tied in floats and
brought down the coast to Joppa (2 Chronicles 2:16). Hop across the drifting floats,
gather the timber and bring it ashore before night. There are twelve works, one for each
part of the house, each with a verse from the King James Version.

Open `index.html` in any browser. There is no build step and no server.

![Cedars to Joppa](screenshot.png)

## How to play

- Hop onto a fresh row of floats to take **one timber**. The row is then taken. When all
  four rows are taken, all four are fresh again.
- With the full load, hop to the **far shore**. The house grows as you work.
- Hop into the water, drift off the side, or let **night** fall, and you lose one of your
  three lives. You keep your timber.
- Walk to a **basket of wheat** as it rides by for extra points.

| New | From | What to know |
|---|---|---|
| Swells | work 5 | Foam at the end of your row means one is coming. Hop to another row. |
| The tide | work 9 | It turns now and then, and every float drifts the other way. |

A life comes with each of these. You can have five lives at most.

## Controls

| Key | Touch or mouse | Action |
|---|---|---|
| `↑` `↓` or `W` `S` | ▲ ▼, a swipe, or a tap above or below you | hop |
| `←` `→` or `A` `D` | ◀ ▶, or drag to the side and hold | walk |
| `Space` | Start | start, go on |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A timber | 10 times the work's number |
| A basket of wheat | 50 |
| A work finished | 100 times its number |
| Each second of daylight left | 2 times the work's number |
| Each life left when the house is finished | 500 |

Any work you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test Frostbite/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
