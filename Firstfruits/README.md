# Firstfruits

> *"Bring the whole tithe into the storehouse."* — Malachi 3:10

A tumbling-tile arcade puzzle on an HTML5 canvas. The firstfruits of the
harvest come down a chute from the threshing floor — barley, grapes, olives,
figs and pomegranates. Catch them on your wicker tray, carry them along, and
set them down in the storehouse bins. Three or more of a kind in a line —
across, up or on the slant — are gathered in, and whatever sat above them
settles down into the gap.

The tray is the whole game. It holds five baskets, bottom first, and you decide
what to catch, what order to set it down in, and what to throw back up the
chute. Miss a basket and it spills; spill three and the harvest is over.

![Firstfruits](screenshot.png)

## How to play

Open `index.html` in any modern browser — no build step, no server, no
dependencies.

### Controls

| Action | Keyboard | Pointer |
|---|---|---|
| Move the tray | `←` `→` or `A` `D` | move across the board |
| Set a basket down | `↓`, `S` or `Space` | click / tap |
| Throw a basket back | `↑` or `W` | right-click |
| Pause / resume | `P` | — |
| Start / restart | `Space` or `Enter` | **Start** button |

### Rules

- **Catching.** The tray holds five baskets. A basket reaching the foot of the
  tray's lane is caught and goes on top of the stack. One that reaches the foot
  of any other lane — or of a full tray — spills, and costs you one of your
  three spare trays.
- **Setting down.** You always set down the basket at the *bottom* of the
  stack, into the storehouse column under the tray. A column already five deep
  will not take another; nothing is lost, but nothing moves either.
- **Throwing back.** The basket on *top* of the stack can be thrown back up the
  chute. It is free — the only cost is the line you might have made with it.
- **Gathering in.** Three or more of a kind in a line are carried away, the
  baskets above settle down, and a line made by that settling scores as a
  chain, worth more each link.
- **Waves.** Wave 1 asks for three lines gathered; every wave after that asks
  for one more, and the baskets come faster and thicker. Meeting the goal pays
  a bonus and starts the next wave with an empty storehouse.

### Scoring

| Lines | Across | Up | Slanted |
|---|---|---|---|
| 3 of a kind | 50 | 100 | 150 |
| 4 of a kind | 150 | 300 | 450 |
| 5 of a kind | 400 | 800 | 1200 |

Each link of a chain multiplies the line beneath it: the second link is worth
double, the third triple, and so on. Clearing a wave pays `100 × wave`.

Your best score is kept in the browser's local storage.

## Under the hood

`game.js` is a single plain script — no modules, no build. The rules of the
storehouse are pure functions (`findLines`, `collapse`, `lineScore`) over a
well of five columns, and every bit of motion runs through `step(dt)`, so the
Playwright tests drive the game frame by frame instead of waiting on the clock.
See [DESIGN.md](DESIGN.md) for the full design and the assumptions behind it.

## Tests

From the repository root:

```powershell
npx playwright test Firstfruits/tests/
```
