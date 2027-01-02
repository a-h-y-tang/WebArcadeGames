# Vineyard Keeper

> And I will rebuke the devourer for your sakes, and he shall not destroy the
> fruits of your ground.
> — Malachi 3:11

Caterpillars are winding down through the vines. Flick pebbles from the path below
to send them off, and save what grapes you can. Twelve vineyards, from the Brook of
Eshcol to the Vine and Fig Tree, each with its own planting and a verse from the
King James Version.

Open `index.html` in any browser. There is no build step and no server.

![Vineyard Keeper](screenshot.png)

## How to play

A caterpillar crawls along a row until it meets a wall or a cluster of grapes, then
comes down a row and turns back. A pebble sends one segment off as a butterfly and
leaves a cluster where it was. Hit one in the middle and it becomes two.

At the bottom it wanders about on your path. If it touches you, you lose a life, and
whatever is left starts again from the top.

A cluster stops your pebbles, and four bring it down. Caterpillars eat the ones they
come down on. Every good cluster left at the end is worth points.

| Also in the vineyard | From | Points | What to know |
|---|---|---|---|
| Water jar | vineyard 1 | 50 | Comes when half the segments have gone. Walk over it to make every cluster whole and good again. |
| Grasshopper | vineyard 3 | 50 | Leaps across your path and eats what it lands on. Do not let it touch you. |
| Snail | vineyard 6 | 100 | Spoils the clusters in its row. A caterpillar that meets a spoiled one rushes straight down. |
| Two caterpillars | vineyard 9 | | One from each side. |

## Controls

| Key | Touch or mouse | Action |
|---|---|---|
| arrows or `W` `A` `S` `D` | the pad | move |
| `Space` | Flick | flick a pebble, or hold to keep flicking |
| | hold on the vineyard | the keeper goes there, flicking |
| `P` | ❚❚ | pause |

One pebble is in the air at a time, so the closer you are, the sooner you can flick
again, up to five a second.
It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A segment sent off | 10 |
| A cluster brought down | 1 |
| A vineyard kept | 100 times its number |
| Each good cluster still on the vine | 5 |
| Each life left after the last vineyard | 500 |

You have three lives, and gain one after the fourth and eighth vineyards. Any
vineyard you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test VineyardKeeper/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
