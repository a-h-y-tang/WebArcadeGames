# Good Tidings

> How beautiful upon the mountains are the feet of him that bringeth good tidings,
> that publisheth peace.
> — Isaiah 52:7

The way home to Zion is open, and you carry the news. Run through twelve valleys and
passes of the Bible, call out to everyone you meet, and wake the watchman at every gate.

The places and verses are from the Bible; the travellers and gates are made up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Good Tidings](screenshot.png)

## How to play

- You run on by yourself, so steer. The walls, flocks, riders, loose stones and shut
  gates each cost a life if you run into them. You have three.
- **Call out** and the nearest person in front of you hears the news, rejoices and leaves the path.
  Up to six calls can be in the air at once, and holding the button goes on calling.
- Your **strength** runs down, and faster the faster you go. Run over a **well** to
  drink; go slowly there and you drink more. Whoever draws the water can be told the news
  for points too, but then they hurry home and you cannot drink there.
- A **gate** opens when its watchman hears you. Each one quickens your pace a little.
  Pass the last gate to finish the valley.
- **Loose stones**, from Mount Tabor on, wait beside a wall and roll across as you come
  near. A stone cannot hear you. Go round it.

A valley is laid out anew each time you run it.

## Controls

| Key | Touch | Action |
|---|---|---|
| `←` `→` or `A` `D` | ◀ ▶ | steer |
| `↑` `↓` or `W` `S` | ▲ ▼ | quicken, ease off |
| `Space`, `Enter`, `Z` or `X` | Call | call out |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Flock and shepherd | 30 |
| Rider | 60 |
| Well | 80 |
| Gate | 500 |
| Finishing a valley | 1000 |
| Each point of strength left at the end, of 100 | 5 |

You gain a life after the fourth and eighth valleys. Any valley you have reached can be
started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test CanyonRaider/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
