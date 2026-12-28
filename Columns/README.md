# Twelve Foundations

A falling-jewel puzzle on an HTML5 canvas (the folder is still called `Columns`).
Jewels drop in upright groups of three. Slide a group, **cycle** the order of its
colours, and let it land. Three or more of a colour in a line, across, down **or
at a slant**, vanish; whatever was above falls, and new lines clear too.

The twelve stages are named after the twelve stones in John's vision of the holy
city:

> "And the foundations of the wall of the city were garnished with all manner of
> precious stones." (Revelation 21:19)

![Twelve Foundations](screenshot.png)

## How to play

Open `index.html` in any modern browser, on a computer or a phone.

| Action | Keys | Finger or mouse on the well |
|---|---|---|
| Move left / right | **←** / **→** or **A** / **D** | Drag sideways |
| Cycle the colours | **↑** or **W** | Tap or click |
| Lower | **↓** or **S** | Drag down |
| Drop | **Space** | Flick down |
| Pause / resume | **P** | ❚❚ button (phone) |
| Choose a stage | **←** / **→** on the start or game over screen | ◀ ▶ |

A phone also gets on-screen arrows, **Drop** and ❚❚. The well resizes to fit any
screen, upright or sideways.

### Rules

- Clear the number of jewels shown under **To clear** to finish the stage. The
  score carries on into the next one.
- Each jewel is worth 10 points, times 2 for the second link of a chain, times 3
  for the third, and so on. Finishing a stage adds 50 points times its number.
- An outline shows where the group will land, and **Next** shows what follows.
- **Pearls** come every fifteenth group. A pearl clears every jewel of the colour
  it lands on.
- **Rough stones** never match. One breaks when a jewel beside it clears.
- If a new group cannot get in at the top, the game is over. You can start again
  from any stage you have reached.

### The stages

| | Stone | Colours | To clear | | Stone | Colours | To clear |
|---|---|---|---|---|---|---|---|
| 1 | Jasper | 4 | 30 | 7 | Chrysolite | 5 | 66 |
| 2 | Sapphire | 4 | 45 | 8 | Beryl | 5 | 72 |
| 3 | Chalcedony | 4 | 51 | 9 | Topaz | 6 | 60 |
| 4 | Emerald | 5 | 48 | 10 | Chrysoprase | 6 | 72 |
| 5 | Sardonyx | 5 | 54 | 11 | Jacinth | 6 | 84 |
| 6 | Sardius | 5 | 60 | 12 | Amethyst | 6 | 99 |

Each stage falls faster than the one before. **All Manner** is the endless game,
open from the start: six colours, and a faster level every 30 jewels.

The best score and the furthest stage are saved in the browser.

## Development

From the repository root:

```powershell
npm install
npx playwright test Columns/tests/
```

`DESIGN.md` explains how the code works. See the root [README](../README.md) for
full setup instructions.
