# Sparrow's Garden

*"Are not two sparrows sold for a penny? Yet not one of them will fall to the
ground outside your Father's care."* — Matthew 10:29

A maze game on an HTML5 canvas. A sparrow hops the gravel paths of a walled
garden, pecking up every seed scattered along them, while four garden cats
prowl the same paths. Peck a sunflower head and the cats turn shy for a few
seconds — reach one then and it scampers home to the shed. Clear a garden and
the sparrow moves on to the next of **twelve** on the estate.

Nobody is hurt in this garden: a cat that catches the sparrow only startles it
home, and a shy cat the sparrow reaches simply runs back to the shed.

## How to play

Open `index.html` directly in a browser — no build step or server needed.

### Controls

| Input | Action |
|---|---|
| Arrow keys / **W A S D** | Hop up, left, down, right |
| **P** or the Pause button | Pause / resume |
| Swipe across the garden | Hop that way (touch screens) |
| On-screen d-pad | Hop that way (phones and tablets) |
| Any direction key, a swipe, **Space**, **Enter** or **Start** | Begin play |
| Restart button | Start a new game |

On a phone or tablet a d-pad and a **❚❚** pause button appear under the garden,
the page zooms out so the whole plot is on screen, and the garden stays fully
visible with the phone on its side. Nothing is hidden on a phone that a desktop
player can see.

Turn early — the sparrow takes a queued turn at the first corner that allows
it, and carries straight on until then.

### Scoring

| | Points |
|---|---|
| Seed | 10 |
| Sunflower head | 50 |
| Berry | 100 |
| Shooing a shy cat | 200, then 400, 800, 1600 in one sunflower |

Peck every seed and sunflower to clear a garden — 204 of them in the first —
and the sparrow moves on to the next garden, with quicker cats and a shorter
spell of shyness. A berry ripens on the garden's bare patch of earth once sixty
seeds have gone and stays for eight seconds.

### The twelve gardens

The sparrow works its way round the estate in order, then starts again:

| # | Garden | To clear | | # | Garden | To clear |
|---|---|---|---|---|---|---|
| 1 | The Kitchen Garden | 204 | | 7 | The Cedar Walk | 194 |
| 2 | The Walled Orchard | 189 | | 8 | The Lily Field | 200 |
| 3 | The Olive Terrace | 191 | | 9 | The Mustard Hedge | 201 |
| 4 | The Vine Rows | 185 | | 10 | The Wheat Furrows | 189 |
| 5 | The Fig Court | 210 | | 11 | The Pomegranate Walk | 194 |
| 6 | The Herb Knot | 194 | | 12 | The Brook Garden | 194 |

Each has its own walls, its own bare patch for the berry and its own way round.
By the thirteenth garden the cats are at their top speed and shyness is down to
two and a half seconds, so the Kitchen Garden comes round a far harder place
than it was.

You have three lives. Your best score is saved in your browser.

### The cats

| Cat | How it hunts |
|---|---|
| **Tabby** | straight for the sparrow |
| **Ginger** | four cells ahead of where the sparrow is going |
| **Smoke** | cuts across, aiming through Tabby at the path ahead |
| **Snowy** | chases only inside eight cells, then wanders back to her corner |

All four head for their own corners for the first few seconds of each garden,
and again for a spell part-way through — a breather worth waiting for.

## Development

Tests live in `tests/` and run with the repository's Playwright setup:

```powershell
npx playwright test SparrowsGarden/tests/
```

That covers both the desktop suite and the phone suite
(`sparrows-garden.touch.spec.js`), which plays the game on an emulated
iPhone 13 using only the d-pad, swipes and taps.

`DESIGN.md` explains how the code is put together.
