# Land of Inheritance

> There Joshua divided the land unto the children of Israel according to their divisions.
> — Joshua 18:10

A quiet puzzle of stones and fields. There are twelve lands, one for each tribe that was
given ground in Joshua 13 to 19, and they grow from 7×7 squares to 11×11. The stones fall
differently every time, always with exactly one answer that can be reached without a guess.

Open `index.html` in any browser. There is no build step and no server.

![Land of Inheritance](screenshot.png)

## How to play

- **Divide the whole land into fields.** A field is a square or a rectangle.
- **Every field has exactly one stone in it**, and as many squares as the number on the
  stone.
- A field of the wrong size may stand while you think. It is red, with a broken border,
  and does not count.
- A gold border means the size is right. It does not promise that the place is.

| Mouse or touch | Key | Action |
|---|---|---|
| Drag from corner to corner, or click or tap each corner | Arrows or `W` `A` `S` `D`, with `Space` at each corner | mark a field |
| Click or tap the same corner again | `Esc` | let go of a corner |
| Click, tap or right-click a field | `Backspace` or `Delete` | clear it |
| Undo | `U` or `Ctrl`+`Z` | take back a move |
| Hint | `H` | mark one field and say why |
| Restart | `R` | clear the land, except fields set by hints |
| New land | `N` | other stones on ground of the same size; Undo brings the old back |
| Menu | `Esc` or `M` | leave the land; the journey is kept |

## Scoring

| | Points |
|---|---|
| Each square in a field you marked | 10 |
| Care, for each such square | 10 |
| Each field of the right size marked over the fewest needed | −20, from care only |
| Each square in a field set by a hint | 0 |
| A hint that takes wrong fields away | −100, but a land never pays less than 0 |

If something on the land is wrong, a hint takes that away instead of marking a field.
Slips of the wrong size cost nothing. There is no clock and no way to lose.

The journey is saved after every move. **End and keep score** on the menu finishes it
early. Any land you have reached can be the start of a new journey.

The best five scores are kept in the browser with the names you give them. Open them with
**High scores** on the menu.

## Tests

```powershell
npx playwright test LandOfInheritance/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
