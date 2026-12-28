# Stacker

The classic arcade tower-builder, on an HTML5 canvas. A block slides back and
forth at the top of your tower — tap to drop it. Whatever hangs over the block
below gets sliced off, so the tower narrows with every imperfect drop. Miss the
stack completely and the block is lost, along with one of your three lives.

The climb is divided into **twelve named storeys**. Each one is a fixed number
of blocks tall and slides faster than the last. Finish the twelfth and the tower
is complete.

![Stacker screenshot](screenshot.png)

## How to play

- A block slides left and right at the top of the tower.
- **Drop** it with **Space**, **↓**, **Enter**, or by **clicking or tapping** the
  tower.
- The part of the block that overhangs the one below is trimmed away — so line
  it up! A near-perfect drop keeps its width (and regrows a little), letting you
  recover from earlier trims. Stack perfect drops back to back and the tower
  tells you about the streak.
- Drop with **no overlap at all** and the block falls away: that costs one of
  your **three lives**. Lose all three and the run is over.
- Each block you place slides a little faster than the last, and every new
  storey starts faster again.
- Clearing a storey hands some width back as a reward, so a bad patch early on
  need not sink the whole climb.
- Your score is the number of blocks stacked. Your **Best** is saved between
  sessions.

### The twelve storeys

| # | Storey | Blocks |
|---|---|---|
| 1 | Foundation | 4 |
| 2 | Ground Floor | 4 |
| 3 | The Colonnade | 5 |
| 4 | Second Storey | 5 |
| 5 | The Gallery | 5 |
| 6 | The Terrace | 6 |
| 7 | The Balcony | 6 |
| 8 | The Clock Face | 6 |
| 9 | The Belfry | 6 |
| 10 | The Lantern | 7 |
| 11 | The Crown | 7 |
| 12 | The Spire | 8 |

Sixty-nine blocks in all.

### Controls

| Input | Action |
|---|---|
| Space / ↓ / Enter | Drop the block (and start / restart) |
| Click or tap the tower | Drop the block |
| P, or the ❚❚ button | Pause / resume |
| Start / Play Again button | Start or restart |

There is no left/right control on purpose: the block moves on its own, and the
only thing that matters is *when* you drop it.

## On a phone

The tower is sized to whatever screen it is opened on, so it fills a phone
portrait screen without the page having to be zoomed out. One tap anywhere on
the tower drops the block, and a ❚❚ button in the corner pauses.

## Running it

Open `index.html` directly in any modern browser — no build step or server
needed.

## Tests

Playwright tests live in `tests/`. From the repo root:

```powershell
npx playwright test Stacker/tests/
```

`stacker.spec.js` runs on a desktop browser; `stacker.touch.spec.js` runs on an
emulated phone with touch only.

See [DESIGN.md](DESIGN.md) for the design, mechanics, the bugs fixed in the last
polishing pass, and how the code is structured for deterministic testing.
