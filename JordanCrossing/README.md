# Jordan Crossing

*"He makes me lie down in green pastures, he leads me beside quiet waters."*
— Psalm 23:2

A road-and-river crossing game built with HTML5 Canvas. Help a little lamb hop
across a busy caravan road and the log-strewn River Jordan to reach the safety of
the sheepfolds, without getting knocked over or swept away.

## How to Play

Open `index.html` in any modern browser — no build step, no dependencies. It
fits phones, tablets and desktops alike.

| Input | Action |
|---|---|
| Arrow keys or WASD | Hop one cell |
| P | Pause / resume |
| Any arrow / WASD | Start or restart |
| Swipe or tap the board | Hop (touch screens) |
| On-screen d-pad and ❚❚ | The same hops and pause (touch screens) |

**Objective:** Guide the lamb from the bottom start row up to one of the five
empty **sheepfolds** at the top.

- **Caravan road (lower half):** dodge the camels, donkeys and carts — getting
  knocked over costs a life.
- **River Jordan (upper half):** the water is too deep, so ride the floating
  **logs** across. A log will carry your lamb along; ride it off the screen edge
  and you are swept away. Hop back onto dry land and the lamb lines up with the
  grid again.
- **Home:** land squarely in an empty sheepfold to score. Miss the folds and
  you lose a life. Fill all five folds to complete the stage.

## The twelve crossings

Filling all five folds moves you on to the next stage. The twelve follow
Israel's crossing of the Jordan in Joshua 3–4, with the shepherd imagery of
Psalm 23 at either end:

| # | Stage | | # | Stage |
|---|---|---|---|---|
| 1 | Quiet Waters | | 7 | Waters Stand in a Heap |
| 2 | Green Pastures | | 8 | Dry Ground in the Midst |
| 3 | The Camp at Shittim | | 9 | Twelve Stones Taken Up |
| 4 | Fords of the Jordan | | 10 | The Camp at Gilgal |
| 5 | The Ark Goes Before | | 11 | Plains of Jericho |
| 6 | Feet at the Brink | | 12 | Home to the Fold |

Each stage is faster than the one before it; the later ones also shorten the
logs and put more traffic on the road. Get past the twelfth and the crossings
keep coming, harder still — but never beyond what a steady hand can time.

**Scoring:** +10 for each new row you reach on a trip, +50 for landing in a fold,
and a +100 bonus for completing a full set of folds.

**Lives:** You start with 3. Your best score is saved in `localStorage` and
persists between sessions.

## On a phone

The board sizes itself to the screen, so the game fills a phone without the page
being zoomed out: hop with the on-screen d-pad, or swipe and tap the board
itself. Hold the phone upright — held sideways, the on-screen buttons leave too
little room for the board, and the game will say so.

## Development

Tests live in `tests/` and run with the repo-wide Playwright setup:

```powershell
npx playwright test JordanCrossing/tests/
```

`jordan-crossing.spec.js` is the desktop suite; `jordan-crossing.touch.spec.js`
runs against an emulated iPhone 13 with touch only.

See [DESIGN.md](DESIGN.md) for how the code is structured.
