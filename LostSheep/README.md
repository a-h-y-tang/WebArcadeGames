# Lost Sheep

*"Rejoice with me; I have found my lost sheep."* — Luke 15:6

A shepherd walks twelve pastures of Scripture gathering lost lambs. Every lamb
he reaches falls in behind him, so the flock grows longer and harder to steer,
and the dry stone walls close in pasture by pasture. Built with HTML5 Canvas —
no build step, no dependencies.

## How to Play

Open `index.html` in any modern browser, or play it on a phone.

| Input | Action |
|---|---|
| Arrow keys or WASD | Steer the shepherd |
| Any arrow / WASD | Start, carry on, or try again |
| P | Pause / resume |
| R | Start the current pasture over |
| Swipe or the on-screen d-pad | Steer, on a phone |

**Objective:** Gather the pasture's quota of lambs. Each lamb is worth 10 points
and joins the flock behind you; meeting the quota clears the pasture and pays a
bonus of 25 points times the pasture number.

**Watch out for:** the edge of the pasture, the dry stone walls, and your own
flock. Any of the three costs one of your three searches and starts the pasture
over — and an unfinished pasture keeps none of its points. Lose all three and
the walk begins again at Green Pastures.

## The twelve pastures

Green Pastures (Psalm 23:2) · Still Waters (Psalm 23:2) · Paths of Righteousness
(Psalm 23:3) · The Sheepfold (John 10:1) · The Open Gate (John 10:9) · Rocky
Ground (Matthew 13:5) · The Hundredth Lamb (Luke 15:4) · Thickets of Thorn
(Luke 8:7) · Valley of the Shadow (Psalm 23:4) · Mountains of Israel
(Ezekiel 34:14) · The Shepherd's Search (Ezekiel 34:12) · Rejoice With Me
(Luke 15:6)

Each one asks for more lambs than the last and walks the flock faster. Gather
all twelve and the whole flock is home.

Your best score and the furthest pasture you have reached are saved in
`localStorage` and persist between sessions.

## How it works

See [DESIGN.md](DESIGN.md) for the grid model, the pasture data, the state
machine and how the board is sized to fit any screen.

## Tests

```powershell
npx playwright test LostSheep/tests/
```
