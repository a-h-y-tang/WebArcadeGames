# Ski Slalom

> He giveth snow like wool: he scattereth the hoarfrost like ashes.
> — Psalm 147:16

Ski down twelve hills. Carve through every gate, keep off the trees, and be home before par.

![Ski Slalom](screenshot.png)

## How to play

Open `index.html` in a browser, or play it from the [game browser](../game-browser/).

| | Keyboard | Mouse | Phone |
|---|---|---|---|
| Carve left and right | `←` `→`, or `A` `D` | point where you want to go | ◀ ▶, or hold a finger on the hill where you want to go |
| Tuck, to go faster | `↓` or `S` | hold the button | Tuck |
| Pause | `P` | | ❚❚ |

`Space` starts the game and goes on to the next hill.

- **Gates** pay when you ski between the poles. Miss one, and two seconds go on your clock.
- **Trees** cost a life and about a second in the snow. For a second after you get up, they do no harm.
- **Turning** slows you down, and **tucking** speeds you up, so tuck on the straights.
- You have three lives. Each hill you finish gives one back, up to five.

## Points

| | |
|---|---|
| A gate | 100 on the first hill, and 25 more on each hill after |
| The finish | 500 |
| No gate missed | 300 |
| Time | 25 for each second under par |

Each hill has narrower gates and more trees than the last, and a verse about the snow or the
hills. Once you have reached a hill you can start from it.

The top five scores are kept in your browser with your name. **High scores** on the menu shows
them.

See [DESIGN.md](DESIGN.md) for how it works.

## Tests

```
npx playwright test /SkiSlalom/tests
```
