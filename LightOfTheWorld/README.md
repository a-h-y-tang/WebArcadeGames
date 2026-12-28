# Light of the World

*"I am the light of the world. Whoever follows me will never walk in darkness,
but will have the light of life."* — John 8:12 (NIV)

A lamp shines into a board of mirrors, prisms and coloured glass. Turn the
mirrors until every lampstand is lit, each in the colour it asks for.

![Light of the World](screenshot.png)

## How to play

Open `index.html` in any modern browser. There is nothing to build or install.

There are **twelve boards**, from *Let There Be Light* (Genesis 1:3) to *No Need
of the Sun* (Revelation 21:23). Solving one opens the next, and your progress is
saved in the browser. Nothing is timed, and the light is always shown as it is.

### The pieces

| Piece | Looks like | What it does |
|---|---|---|
| Lamp | Bronze, with an opening | Shines white light. Blocks other light |
| Mirror | A bar on a round plate | Turns the light 90°. **The only piece you can turn** |
| Prism | A gold square with a dashed diagonal | Lets the light through *and* turns it aside |
| Glass | A coloured diamond | Keeps only its own colours |
| Lampstand | A ring on a stand | Lights when light of **exactly** its colour arrives |
| Wall | Stone | Stops the light |

White light is red, green and blue together. Yellow is red and green, cyan is
green and blue, magenta is red and blue. So yellow glass then cyan glass leaves
green, and red glass then blue glass leaves nothing. Every glass and lampstand
carries its letter — **R G B Y C M W** — so colour is never the only clue.

### Stars

**Par** is the fewest turns that can solve the board.

| Stars | For |
|---|---|
| ★★★ | Solving it in par |
| ★★☆ | Up to one and a half times par, or par with a hint |
| ★☆☆ | Solving it at all |

### Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Turn a mirror | Click or tap it | Arrows or WASD, then Enter or Space |
| Undo a turn | Undo | U |
| Show a mirror to turn | Hint | H |
| Start the board again | Reset | R |
| Choose a board | Boards | L (Esc closes it) |
| Next board | The gold button | Enter, Space or N |

The board sizes itself to the window. On a phone turned sideways, the buttons
move beside it.

### Two tips

- Work backwards: a red lampstand must have red glass, or yellow and magenta,
  somewhere before it.
- Some mirrors are already right, and some boards have one the light never needs.

## Development

See [DESIGN.md](DESIGN.md) for how it works. From the repository root:

```bash
npm install
npx playwright test LightOfTheWorld/tests/
```
