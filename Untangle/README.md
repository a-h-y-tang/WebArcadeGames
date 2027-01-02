# Untangle

> In a ship with Zebedee their father, mending their nets; and he called them.
> — Matthew 4:21

Drag the dots until **no two lines cross**. There are twelve tangled nets, from six dots to
twenty-four. **Every net can be untangled.**

Open `index.html` in any browser. There is no build step and no server.

![Untangle](screenshot.png)

## How to play

- Drag any dot, and its lines go with it. Lines that cross are red and thick.
- The net is done when you let go of a dot and nothing crosses.
- Play the nets in any order. Each keeps its own game, so you can leave one and come back.

| Key | Button | Action |
|---|---|---|
| mouse or finger | the dots | drag a dot |
| arrows | | go to a dot, or move the one in hand (`Shift` for small steps) |
| `Enter` or `Space` | | take a dot up, and put it down |
| `U` or `Ctrl`+`Z` | Undo | take back the last move |
| `R` | Restart | put every dot back; Undo brings your moves back |
| `H` | Hint | mark a dot, and ring the place it should go |
| `N` | ▶ on the menu | go to the next net |
| `Esc` or `M` | Menu | put back a dot in hand, or leave the net; the clock stops |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Each line of the net | 20 |
| Each move short of two a dot | 20 |
| Each second under 10 a line | 1 |
| Each hint | −50 |

An untangled net never pays less than 50. The best five scores are kept in the browser with
the names you give them. Open them with **High scores** on the menu.

## Tests

```powershell
npx playwright test Untangle/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
