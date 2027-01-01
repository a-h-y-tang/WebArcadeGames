# Wheat and Tares

> "Let both grow together until the harvest: and in the time of harvest I will say
> to the reapers, Gather ye together first the tares, and bind them in bundles to
> burn them: but gather the wheat into my barn." (Matthew 13:30)

A minesweeper puzzle on the parable of the wheat and the tares. Tares, a weed that
looks like wheat, are hidden in the field. Gather all the wheat without rooting one up.

![Wheat and Tares](screenshot.png)

## How to play

Open `index.html` in any modern browser.

- A **number** tells how many tares are in the eight squares around it. An empty
  square has none near, so the squares around it are gathered too.
- **Mark** the squares you think are tares. A marked square cannot be gathered.
- Choose a number whose tares are all marked to gather the rest around it.
- **You never have to guess.** The first square and those around it are always wheat,
  and the whole field can be worked out from there. A hint shows a safe square and why.
- There are **twelve fields**, larger and thicker with tares as you go. Rooting up a
  tare costs one of your three tries, and the field is sown afresh.
- **Points**: 100 times the number of the field, one more for each second under three a
  square of wheat, and 25 less for each hint. Each try left at the end is worth 250.
- The top five scores are kept with names, under **High scores**. You can start again
  from any field reached, and a journey is saved as you go.

| | Mouse | Touch | Keyboard |
|---|---|---|---|
| Gather | Click | Tap | Arrows or `WASD`, then `Enter` |
| Mark or unmark | Right-click | Touch and hold | `F` |
| Mark with every click or tap | **Mark** | **Mark** | |

`H` hint, `M` menu.

## Development

From the repository root: `npm install`, then `npx playwright test Minesweeper`. See
[DESIGN.md](DESIGN.md) for how it works.
