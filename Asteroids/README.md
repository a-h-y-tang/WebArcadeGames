# Ice Like Morsels

> He casteth forth his ice like morsels: who can stand before his cold?
> — Psalm 147:17

Row a small boat among the drifting ice and throw salt to break it. Twelve waters,
from the first Hoarfrost to the thaw, each with a verse about winter from the King
James Version.

Open `index.html` in any browser. There is no build step and no server.

![Ice Like Morsels](screenshot.png)

## How to play

The boat turns, rows the way it faces, and coasts when you stop. Whatever leaves one
side of the water comes back at the other, the ice and your salt too.

A large floe breaks into two, each of those into two small ones, and the small ones
melt. Clear them all to go on. Bumping into ice costs a life; the boat then starts
again from the middle and is safe while it blinks.

| Ice | From | Large, middle, small | What to know |
|---|---|---|---|
| White | water 1 | 20, 50, 100 points | Drifts straight. |
| Blue | water 4 | 40, 100, 200 points | Takes two throws. |
| Green | water 6 | 20, 50, 100 points | Drifts in a curve. |

- Once in each water a **cruse of salt** (2 Kings 2:20) floats by. Row into it for 50
  points and three handfuls a throw for eight seconds.
- In waters 7, 8, 11 and 12 the **wind** pushes the boat. The arrow in the corner shows
  its way.

## Controls

| Key | Touch or mouse | Action |
|---|---|---|
| `←` `→` or `A` `D` | ◀ ▶ | turn |
| `↑` or `W` | Row | row |
| `Space` | Salt | throw, or hold to keep throwing |
| | hold on the water | turn to that point and throw |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

Besides the ice, clearing a water pays 100 times its number, and each life left after
the last one pays 500. You have three lives, and gain one after the fourth and eighth
waters. Any water you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test Asteroids/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
