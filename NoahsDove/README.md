# Noah's Dove

*"When the dove returned to him in the evening, there in its beak was a freshly
plucked olive leaf!"* — Genesis 8:11

A one-button flying game. After the flood, Noah sends out a dove to find dry
land. Keep her in the air and steer between the storm clouds above and the
mountain peaks rising from the waters below, through **twelve flights** that
follow Genesis 8 verse by verse.

![Noah's Dove screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser — no build step, no dependencies.

| Input | Action |
|---|---|
| Space / ↑ / W | Flap (also starts and restarts) |
| Click, or tap anywhere | Flap |
| P, or the ❚❚ button on a phone | Pause / resume |

- Gravity always pulls the dove down. Flap to climb, then let her fall.
- Each gate you clear scores a point. The dots along the bottom show how many
  are left in this flight.
- Gather **olive leaves** for a point each. Every ten restore a lost life.
- You have **three lives**. After a crash the dove hovers in clear air until you
  flap, and the gates you have cleared stay cleared.
- From the fifth flight there are **winds** between some gates. The arrows show
  whether they lift or press.
- **Continue** starts from the furthest flight you have reached, with a fresh
  score.

## The twelve flights

| # | Flight | Verse | Gates |
|---|---|---|---|
| 1 | A Wind over the Waters | Genesis 8:1 | 4 |
| 2 | The Rain Is Stilled | Genesis 8:2 | 5 |
| 3 | The Waters Go Down | Genesis 8:3 | 5 |
| 4 | The Ark at Rest | Genesis 8:4 | 6 |
| 5 | The Tops of the Mountains | Genesis 8:5 | 6 |
| 6 | The Open Window | Genesis 8:6 | 7 |
| 7 | The Dove Goes Out | Genesis 8:8 | 7 |
| 8 | No Place to Rest | Genesis 8:9 | 8 |
| 9 | Seven Days More | Genesis 8:10 | 8 |
| 10 | The Olive Leaf | Genesis 8:11 | 9 |
| 11 | Sent Out Again | Genesis 8:12 | 9 |
| 12 | Dry Land | Genesis 8:13 | 10 |

Each flight is a little faster and tighter than the last, and the flood sinks a
little lower. Your best score and furthest flight are saved in the browser.

## Tests

```powershell
npx playwright test NoahsDove/tests/
```

`noahs-dove.spec.js` runs on a desktop browser, `noahs-dove.touch.spec.js` on an
emulated phone using touch only. See [DESIGN.md](DESIGN.md) for how it works.
