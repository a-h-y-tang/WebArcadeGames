# Hedge of Thorns

> "The way of the slothful man is as an hedge of thorns: but the way of the
> righteous is made plain." (Proverbs 15:19)

Two travellers cross a field in opposite directions. On your turn, walk one square
or plant a hedge to make the other's way longer. Be first to the far side.

![Hedge of Thorns](screenshot.png)

## How to play

Open `index.html` in any modern browser. You are the traveller in blue, starting at
the bottom. Reach any square of the top row before the other reaches the bottom.

- A **hedge** is two squares long. Hedges cannot cross or overlap, and each traveller
  has only so many.
- **Nobody may be shut in.** A hedge that would leave no way home is refused.
- **Face to face**, you pass straight over the other traveller. If a hedge or the edge
  is behind them, you step round to either side.
- There are **twelve fields**, each with a stronger opponent or older hedges to work
  round. You have three tries to lose in all, and can start again from any field reached.
- **Points** are for each win: more for later fields and longer leads. Hints, undos and
  restarts cost a few. The top five scores are kept with names, under **High scores**.
- **Two players** can share one screen on the plain field.

| | Mouse | Touch | Keyboard |
|---|---|---|---|
| Walk | Click a marked square | Tap a marked square | Arrows or `WASD` |
| Hold out a hedge | Point at a gap | Tap or drag on the field | `Enter`, then arrows |
| Turn it | Right-click, or **Turn** | **Turn** | `R` |
| Plant it | Click | Tap it again, or **Plant** | `Enter` |
| Put it away | | | `Esc` |

`H` hint, `U` undo, `M` menu.

## Development

From the repository root: `npm install`, then `npx playwright test Quoridor`. See
[DESIGN.md](DESIGN.md) for how it works.
