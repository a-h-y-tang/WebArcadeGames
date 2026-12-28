# Lamps Burning

*"Be dressed ready for service and keep your lamps burning."* — Luke 12:35 (NIV)

Press a lamp and it changes, along with its neighbours above, below, left and
right. Light every lamp on the board.

![Lamps Burning](screenshot.png)

## How to play

Open `index.html` in any modern browser. There is nothing to build or install.

There are **twelve boards**, each shaped after a light in Scripture, from *Let
There Be Light* (Genesis 1:3) to *The City Foursquare* (Revelation 21:23).
Lighting one opens the next, and your progress is saved in the browser.

**Par** is the fewest presses that can light the board.

| Stars | For |
|---|---|
| ★★★ | Lighting it in par |
| ★★☆ | Up to one and a half times par, or par with a hint |
| ★☆☆ | Lighting it at all |

### Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Press a lamp | Click or tap it | Arrows, then Enter or Space |
| Undo a press | Undo | U |
| Show a good lamp to press | Hint | H |
| Start the board again | Reset | R |
| Deal a new board, same shape and par | New | N |
| Choose a board | Boards | L |

The board sizes itself to the window. On a phone turned sideways, the buttons
move beside it.

### Two tips

- The order of your presses never matters.
- Pressing a lamp twice is the same as not pressing it, so no board ever needs a
  lamp pressed more than once.

## Development

See [DESIGN.md](DESIGN.md) for how it works. From the repository root:

```bash
npm install
npx playwright test LightsOut/tests/
```
