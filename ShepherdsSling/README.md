# Shepherd's Sling

> He chose David also his servant, and took him from the sheepfolds.
> — Psalm 78:70

David keeps the flock at twelve folds, from Bethlehem to Hebron. Wolves, bears and
lions drift in under balloons. Ride the basket up and down the rope, match a beast's
height, and sling a stone through its balloon before it reaches the sheep.

The places and verses are from the Bible; the balloons and the basket are made up for
the game.

Open `index.html` in any browser. There is no build step and no server.

![Shepherd's Sling](screenshot.png)

## How to play

- Only **three stones** can be in the air at once, so aim.
- A **beast that reaches the fold** costs a life. You have three.
- **Rocks** fly back at you. Ride out of the way or knock them down. One that hits the
  basket costs a life.
- **Bears**, from Gibeah on, are slow but have two balloons. **Lions**, from
  Adullam on, are quick and throw nothing.
- In some folds there is **wind**, and the beasts sway up and down. Aim ahead of them.
- Once in each fold a **boulder** drifts by. Hit it and it falls on every beast below.
- Turn back every beast to finish the fold.

Nobody is hurt: a beast without its balloon drops to the grass and runs home.

## Controls

| Key | Mouse | Touch | Action |
|---|---|---|---|
| `↑` `↓` or `W` `S` | move over the board | ▲ ▼, or a finger on the board | ride the basket |
| `Space` or `Enter` | click | Sling | sling a stone; hold for more |
| `P` | | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Rock | 25 |
| Wolf | 100 |
| Bear | 100 for each balloon |
| Lion | 200 |
| Each beast under the boulder | 200 |
| Finishing a fold | 500 |
| Losing no life in it | 500 more |

You gain a life after the fourth and eighth folds. Any fold you have reached can be
started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test ShepherdsSling/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
