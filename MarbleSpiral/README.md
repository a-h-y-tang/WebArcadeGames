# Threefold Cord

> A threefold cord is not quickly broken. — Ecclesiastes 4:12

Balls of yarn roll along a winding groove towards the tangle basket. Throw yarn into the
line: three or more alike that touch are twisted into a cord. There are twelve works to
finish, from the ten curtains of the tabernacle to the day "all the work" was done
(Exodus 26 to 39).

The verses are from the Bible; the rolling yarn and the basket are made up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Threefold Cord](screenshot.png)

## How to play

- Use **all the yarn** in a work before the first ball drops into the basket. If one
  does, you lose one of your three lives and the work begins again.
- A thrown ball joins the line where it lands and **pushes the yarn behind it back**. In
  front of the first ball, it brings the line a place nearer the basket.
- **Chains.** A cord leaves a gap, and the yarn behind hurries to close it. If the ends
  that meet make three alike, they are a cord too, worth double, then triple, and so on.
- **Gold thread**, from the fourth work: a cord with a gold-ringed ball counts double, and
  the line rests for three seconds.
- After two and a half minutes in one work the line begins to quicken.
- Every colour has its own sign, so the game does not depend on telling colours apart.

## Controls

| Mouse | Keys | Touch | Action |
|---|---|---|---|
| move | `←` `→` or `A` `D` | drag on the board | aim |
| click | `Space` or `Enter` | lift your finger | throw |
| right-click, or click the spindle | `S` | Swap, or tap the spindle | swap the two balls |
| | `P` | ❚❚ | pause |

To throw nothing after all, bring your finger back to the spindle and lift it there. The
game plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Cord | 10 for each ball, × its place in the chain, × 2 with gold thread |
| Finishing a work | 100 × its number |
| Each life left at the very end | 500 |

You gain a life after the fourth and eighth works. Any work you have reached can be
started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test MarbleSpiral/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
