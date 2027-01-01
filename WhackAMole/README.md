# Conies in the Rocks

> The high hills are a refuge for the wild goats; and the rocks for the conies.
> — Psalm 104:18

Hungry conies look out of the clefts of a rock. Toss each one a handful of green before it
ducks back in. Feed enough of them in 30 seconds and go on to the next rock: twelve of them,
from Mount Carmel to the snow of Lebanon, each with a verse of its own.

A cony, in the King James Version, is the rock hyrax: a small brown animal that still lives
among the rocks at En-gedi. The layouts of the rocks are made up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Conies in the Rocks](screenshot.png)

## How to play

| Key | Mouse or touch | Action |
|---|---|---|
| `1` to `9` | press or tap a cleft | toss green to it. `1` is the top left, `9` the bottom right |
| `P` or `Esc` | ❚❚ | pause |
| `Space` or `Enter` | a button | the main button of a card |

It plays on a phone, upright or sideways, and on any size of window. Two thumbs work.

- A round lasts 30 seconds and quickens after 10 and after 20.
- At the first rocks conies come one at a time. Later they come in pairs, in families of three
  in a line, and in trails, one after another.
- When you have fed enough, keep going: every cony counts until the time is up.
- Green tossed at an empty cleft costs nothing.

| | Points |
|---|---|
| A cony fed | 10 |
| A rock cleared with none gone in hungry | 50 |

If too few are fed the journey is over, and you can try again from that rock. Any rock you
have reached can be started from the menu, and a journey you leave can be continued.

The best five scores are kept in the browser with the names you give them. Open them with
**High scores** on the menu.

## Tests

From the repository's root:

```
npx playwright test WhackAMole
```

[DESIGN.md](DESIGN.md) explains how it works.
