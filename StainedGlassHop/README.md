# Stained Glass Hop

> Ye are the light of the world. A city that is set on an hill cannot be hid.
> — Matthew 5:14

Hop a little chorister from pane to pane of a stained glass window. Every pane he
lands on lights up; light them all to finish the window. Twelve windows, each with a
verse and a scene of light, from "Let there be light" to the city that needs no sun.

Open `index.html` in any browser. There is no build step and no server.

![Stained Glass Hop](screenshot.png)

## How to play

He hops diagonally. Hop off the edge, or into a gap, and he falls.

| Key | Touch | Hop |
|---|---|---|
| `←`, `A` or `7` | ↖ | up left |
| `↑`, `W` or `9` | ↗ | up right |
| `↓`, `S` or `1` | ↙ | down left |
| `→`, `D` or `3` | ↘ | down right |
| `P` | ❚❚ | pause |

You can also click or tap the window: he hops that way. It plays on a phone, upright
or sideways, and on any size of window.

| What | From | What to know |
|---|---|---|
| Stone | First Light | Rolls down the window. Touching it costs a life. |
| White dove | The Rainbow | Waits beside the window. Hop to it, and it carries you to the top, once. |
| Draught | The Burning Bush | Blows panes out. It cannot hurt you: catch it. |
| Church cat | The Lampstand | Follows you, and costs a life. Take a dove, and it goes after the dove. |

A dashed ring shows where something is about to drop in.

In some windows a pane needs **two landings**; after one, half of it is lit. In two of
them a lit pane **goes out** if you land on it again. If one last dark pane is under
your feet there, hop to a neighbour, back, and to the neighbour again.

## Scoring

| | Points |
|---|---|
| Lighting a pane, for each landing it needs | 25 |
| Catching a draught, the first three in a window | 300 |
| Sending the cat off after a dove | 500 |
| Finishing a window | 500 |
| Each dove left at the end | 100 |
| Each second left of two minutes | 5 |

You have three lives, and gain one after the fourth and eighth windows. Any window you
have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test StainedGlassHop/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
