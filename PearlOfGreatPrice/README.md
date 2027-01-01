# Pearl of Great Price

*"Again, the kingdom of heaven is like unto a merchant man, seeking goodly
pearls: who, when he had found one pearl of great price, went and sold all that
he had, and bought it."* — Matthew 13:45–46

A loop-drawing logic puzzle on an HTML5 canvas. A merchant's map is strewn with
pearls; your task is to lay **one single closed road** that travels through
every one of them, passing each pearl the way its kind must be passed.

![Pearl of Great Price screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser — no build step, no server, no
dependencies.

### The rules

- **Pale pearl** (white): the road runs **straight through** it, and it
  **turns** in at least one of the two cells beside it.
- **Dark pearl** (black): the road **turns** on it, and runs **straight**
  through the cells on both sides of that turn.
- The road is one closed loop. It never crosses itself and never branches, and
  it does not have to visit every cell — only every pearl.

Each pearl's ring tells you how you are doing: plain while the road has not
reached it, green once it is passed lawfully, red when the road rules it out.

### Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Lay a stretch of road | drag from cell to neighbouring cell | **Shift** + **arrow key** |
| Lift a stretch of road | drag back along it, or drag with the **right button** | **Shift** + **arrow key** back along it |
| Clear one cell | — | **Backspace** / **Delete** |
| Move around the map | — | **arrow keys** |
| Hint | **Hint** button | **H** |
| New map | **New Map** button | **N** |
| Clear the whole road | **Clear Road** button | **R** |

A stroke of the mouse draws or erases depending on what it meets first: start on
empty ground and the whole stroke lays road, start on road already laid and the
whole stroke lifts it.

### Maps

| Map | Board |
|---|---|
| Market road | 7 × 7 |
| Trade route | 9 × 9 |
| Merchant's journey | 11 × 11, with some pale pearls held back |

Every map is generated fresh, so the road is never one you have walked before.
Before a map is dealt, the game counts how many roads fit it and keeps looking
until exactly one does — on the market road that always succeeds, on the trade
route it usually does, and the status line tells you when the map you are
looking at has a single answer. On the largest board a single answer is rare
enough that the game stops looking and simply lets any lawful road win.

A hint lays one more stretch of the merchant's own road, lifting anything of
yours that clashes with it.

## How it works

See [DESIGN.md](DESIGN.md) for the board model, the pearl rules in code, the
map generator (a loop is grown as the boundary of a hole-free, pinch-free region
of the dual grid), the road counter that judges whether a map has a single
answer, and the assumptions taken along the way.

## Tests

The game was built test-first with [Playwright](https://playwright.dev). From
the repository root:

```powershell
npx playwright test PearlOfGreatPrice/tests/
```

The suite covers the pure rules (straights, turns, crossings, single-loop
detection, both pearl rules and their "not ruled out yet" state), map generation
across every level and many seeds, the road counter, mouse strokes and keyboard
play, the buttons, and winning — including walking the whole road out in one stroke of the mouse.
