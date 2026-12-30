# Light Up

> Neither do men light a candle, and put it under a bushel, but on a candlestick;
> and it giveth light unto all that are in the house.
> — Matthew 5:15

A quiet logic puzzle. Set oil lamps so that every square of the room is lit. There
are twelve rooms, from the dwellings of Goshen to the holy city, each with a verse
about light and each with exactly one answer.

Open `index.html` in any browser. There is no build step and no server.

![Light Up](screenshot.png)

## How to play

- A lamp lights its own square and shines along its row and column until a stone or
  the wall stops it. **Every square must be lit.**
- **No lamp may shine on another.** Two that do are ringed in red.
- **A numbered stone needs exactly that many lamps** beside it, not counting
  corners. It turns green with a ✓ when it is right, and red with a ! when it has
  too many. A plain stone may have any number.
- Mark a square ✗ when you have worked out that no lamp can go there. Marks are only
  notes.

| Mouse | Touch | Key | Action |
|---|---|---|---|
| Click | Tap | Arrows, then `Space` or `Enter` | set or take up a lamp |
| Right-click or `Ctrl`+click | Tap and hold | `X` | set or take up a mark |
| Undo | Undo | `U` or `Ctrl`+`Z` | take back a move |
| Restart | Restart | `R` | clear the room, except lamps set by hints |
| Hint | Hint | `H` | set one right lamp and say why |
| Menu | Menu | `Esc` or `M` | leave the room; the journey is kept |
| | | `N` | next room, once this one is lit |

## Scoring

| | Points |
|---|---|
| Light, for each lamp the room needs | 50 |
| Care, for each lamp the room needs | 50 |
| Each lamp set over that number | −10, from care only |
| Each hint | −100, but a room never pays less than 0 |

Undo and Restart are free, but lamps already set still count. There is no clock and
no way to lose. If something on the board is wrong, a hint takes that away instead.

The journey is saved after every move. **End and keep score** on the menu finishes it
early. Any room you have reached can be the start of a new journey.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test LightUp/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
