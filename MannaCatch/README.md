# Manna Catch

*"Then the Lord said to Moses, 'I will rain down bread from heaven for you.'"*
— Exodus 16:4

A catching reflex game, built with plain HTML5 canvas and JavaScript — no build
step, no dependencies. In the wilderness, God fed His people with manna every
morning. A cloud drifts across the sky raining manna; you slide a stack of woven
baskets along the sand to gather it. Miss a flake and it melts, taking a basket
with it. There are twelve mornings to gather: six days, a Sabbath rest, and six
days more.

![Manna Catch screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser, on a computer or a phone. Press
**Space**, or click or tap **Start Game**.

| Input | Action |
|---|---|
| ← / A, → / D | Move the baskets |
| Mouse | The baskets follow the pointer |
| Finger | Drag anywhere on the screen, even below the board, or hold ◀ ▶ |
| Space, or the big button | Start, go on to the next morning, resume |
| ← / →, or ◀ ▶ on the start card | Choose any morning you have reached |
| P, or ❚❚ | Pause / resume |

- Gather an **omer** (10 flakes) to finish a morning. The sixth morning of each
  week asks for a **double portion**, two omers (Exodus 16:22).
- Each flake scores the number of the morning, so later mornings pay more.
- Finishing a morning earns a basket, up to 5. After the sixth morning comes the
  **Sabbath**, when no manna fell, and every basket is mended.
- A flake that reaches the sand costs a basket and melts every flake in the air.
  The omer you were filling starts again; a full one is safe.
- You start with 3 baskets. Lose them all and you can try that morning again.
- Your best score and the furthest morning you reached are saved in the browser.

| # | Morning | What is new |
|---|---|---|
| 1 | What Is It? | Slow and steady |
| 2 | An Omer Each | A little quicker |
| 3 | The Dew Lifts | Flakes sway as they fall |
| 4 | Morning by Morning | A breeze carries them sideways |
| 5 | Wafers and Honey | The cloud turns back in mid-sky |
| 6 | The Double Portion | Two omers |
| 7 | Bread from Heaven | A wider sway |
| 8 | Nothing Left Over | The breeze blows the other way |
| 9 | Before the Sun Is Hot | A quick, restless cloud |
| 10 | White as Coriander | Sway and breeze together |
| 11 | The Cloud Moves On | A restless cloud and wind |
| 12 | A Jar to Remember | Two omers, and everything at once |

## Development

Manna Catch follows the repo-wide test setup. From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test MannaCatch/tests/
```

See [DESIGN.md](DESIGN.md) for how the code is structured and how the simulation
is made deterministic for testing.
