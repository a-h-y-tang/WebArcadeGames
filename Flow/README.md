# Streams in the Desert

> For in the wilderness shall waters break out, and streams in the desert.
> — Isaiah 35:6

A quiet puzzle. Draw a stream from each spring to the other of its colour. Streams
never cross, and every square must be watered. There are twelve places on the
journey, from Hagar's well at Beersheba to the desert in bloom, each with a verse
about water and each with exactly one answer.

Open `index.html` in any browser. There is no build step and no server.

![Streams in the Desert](screenshot.png)

## How to play

- **Drag** from a spring through the squares to its partner. Each pair has its own
  mark as well as its own colour.
- **Drag back** along a stream to take it up again. You can also pick a stream up
  from any of its squares.
- Drawing across another stream **cuts** it. Draw back in the same stroke and it
  mends. You cannot cross a spring.
- Ground turns green when its stream joins two springs.

| Key | Button | Action |
|---|---|---|
| Arrows, then `Space` or `Enter` | | move about the board; begin and end a stream |
| `U` or `Ctrl`+`Z` | Undo | take back a stroke |
| `R` | Restart | clear the board, except what hints laid |
| `H` | Hint | lay one right stream for good |
| `Esc` or `M` | Menu | leave the board; the journey is kept |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Each square of a stream you drew | 10 |
| Care, for each stream you drew | 50 |
| Each stroke over one a stream | −10, from care only |
| A stream laid by a hint | 0 |

Undo and Restart are free, but the strokes already made still count. There is no
clock and no way to lose.

The journey is saved after every stroke, so you can close the page and go on later.
**End and keep score** on the menu finishes it early. Any place you have reached can
be the start of a new journey.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test Flow/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
