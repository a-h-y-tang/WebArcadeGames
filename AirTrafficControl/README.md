# Doves to Their Windows

> Who are these that fly as a cloud, and as the doves to their windows?
> — Isaiah 60:8

Evening is coming and the birds are flying home. Draw each one a way to its own
window or nest, and let no two of them meet. Twelve evenings, each with its own
land and a verse about the birds of the Bible.

Open `index.html` in any browser. There is no build step and no server.

![Doves to Their Windows](screenshot.png)

## How to play

Birds come in from the edges and fly straight on until you lead them. **Drag from
a bird** and it follows the line as you draw. When the line touches the bird's own
home it turns from dashed to solid, and you can let go. **Click or tap a bird** to
wipe its path. Birds turn back at the edges, so none is ever lost.

| Bird | Home | Speed |
|---|---|---|
| Swallow, blue | the pillared court | fastest |
| Dove, white | the round dovecote | fast |
| Sparrow, gold | the nest on the roof | slow |
| Stork, green | the fir tree | slowest |

- An arrow at the edge shows where the next bird will come in.
- Birds that are close are ringed in red. If they touch, both take fright and fly
  off, and you lose a life.
- A bird that flies into **rain** loses its way: its path is wiped.

## Controls

| Input | Action |
|---|---|
| Drag from a bird, by mouse or finger | lead it |
| Click or tap a bird | wipe its path |
| `P` or ❚❚ | pause |
| `Space` or `Enter` | start, go on |
| `←` `→` on the menu | choose an evening |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A bird home | 100 |
| Each bird within 4 seconds of the one before | 50 more than the last, up to 300 |
| An evening finished | 500 |
| No bird took fright all evening | 500 |

You have three lives, and gain one after the fourth and eighth evenings. Any
evening you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test AirTrafficControl/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
