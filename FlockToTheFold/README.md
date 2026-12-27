# Flock to the Fold

*"I am the good shepherd, and know my sheep, and am known of mine."* — John 10:14 (KJV)

A flock-rescue puzzle across twelve hillsides. The gate opens and a stream of
cheerfully wandering sheep tumbles out. They walk, they turn at walls, they fall
off ledges and they stumble into water, and they will keep doing exactly that
unless you, the shepherd, step in.

You never steer a sheep. You hand out a small, fixed stock of **jobs**, one sheep
at a time, and each one becomes a help for everyone behind it: a wall, a shovel,
a drill, a staircase. Bring enough of the flock home to the sheepfold before the
clock runs out.

## How to play

1. Press **Space** or the **Start** button, or pick any open hillside.
2. Pick a job with **1**–**5** or its button.
3. **Click or tap a sheep** (near it is close enough) to give it that job.

| Keyboard and mouse | Phone | Action |
|-------|--------|--------|
| Click a sheep | Tap a sheep | Give it the selected job |
| `1` – `5` | Job buttons | Select Blocker / Digger / Basher / Builder / Floater |
| `Space` | Still | Hold the hillside still, or let it go on. You can give jobs while it is still |
| `F` | Fast | Three times the speed, on and off |
| `P` | ❚❚ | Pause and resume. The pause card also lets you change hillside |
| `R` | ↻ | Restart this hillside, or retry it after a loss |

The board shows the level, how many are **Saved**, how many you **Need**, how
many are **Out** of the gate, the **Time** left and your **Best** run.

Winning a hillside opens the next. The most sheep you have brought home on each
one is kept in the browser and shown on the picker.

## The jobs

| Job | What it does |
|---------|--------------|
| **Blocker** | Stands still and turns the others around. Permanent, and it does not come home. |
| **Digger** | Tunnels straight down until it breaks into open air or hits stone. |
| **Basher** | Walks up to twelve cells to find a wall, then tunnels straight through it. Stone stops it. |
| **Builder** | Lays up to twelve bricks as a staircase. |
| **Floater** | Falls at half speed and survives a drop of any height. |

A drop of more than sixteen cells is too much for an ordinary sheep, and so is
any water. Dirt and bricks can be dug; grey stone cannot.

## The hillsides

| # | Name | Reference | What it asks for |
|---|------|-----------|------------------|
| 1 | A Good Pasture | Ezekiel 34:14 | Nothing: watch how sheep move |
| 2 | Beside Still Waters | Psalm 23:2 | Blocker |
| 3 | Isaac's Wells | Genesis 26:18 | Digger |
| 4 | Make Straight a Highway | Isaiah 40:3 | Basher |
| 5 | Jacob's Stair | Genesis 28:12 | Builder |
| 6 | Under His Wings | Psalm 91:4 | Floaters |
| 7 | Valley of the Shadow | Psalm 23:4 | Builder, basher |
| 8 | Cave of Adullam | 1 Samuel 22:1 | Digger, well placed |
| 9 | Until He Find It | Luke 15:4 | Every sheep home |
| 10 | The Narrow Gate | Matthew 7:14 | Digger, basher |
| 11 | Watch by Night | Luke 2:8 | Builder, basher, builder |
| 12 | One Fold, One Shepherd | John 10:16 | Digger, basher, builder, digger |

## Files

| File | What's in it |
|------|--------------|
| `index.html` | Page shell, and the phone buttons |
| `style.css` | Presentation, and the upright and sideways layouts |
| `game.js` | Grid, hillsides, sheep, renderer, input, fitting |
| `DESIGN.md` | How it works, bugs fixed, and the assumptions behind it |
| `tests/flock-to-the-fold.spec.js` | The rules, one at a time |
| `tests/hillsides.spec.js` | All twelve hillsides played through, and progress |
| `tests/shepherding.spec.js` | Picking sheep, Still, Fast, pausing, fitting |
| `tests/flock-to-the-fold.touch.spec.js` | Played by touch on an emulated phone |
| `tests/solutions.js` | A walkthrough for every hillside (spoilers) |

Open `index.html` in any browser; there is no build step. Tests, from the
repository root:

```
npx playwright test FlockToTheFold/tests/
```
