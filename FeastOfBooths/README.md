# Feast of Booths

> Ye shall dwell in booths seven days; all that are Israelites born shall dwell in
> booths: that your generations may know that I made the children of Israel to dwell
> in booths, when I brought them out of the land of Egypt.
> — Leviticus 23:42–43

A quiet logic puzzle about keeping the feast. Pitch a booth of branches beside every
palm, working out where each goes from the numbers at the edges. A journey of twelve
camps runs from Succoth to Jerusalem, and there are fresh camps without end.

Open `index.html` in any browser. There is no build step and no server.

![Feast of Booths](screenshot.png)

## How to play

- **Every palm needs one booth of its own**, directly above, below, left or right of
  it. A palm may have two booths beside it, but only one of them is its own.
- **No two booths may touch**, not even at a corner.
- **The numbers count the booths** in each row and column. One turns green with a ✓
  when it is right, and red with a ! when there are too many.
- Brush a square to sand when you have worked out that nothing goes there. Sand is
  only a note.

Every camp has exactly one answer, and none needs a guess.

| Mouse | Touch | Key | Action |
|---|---|---|---|
| Click | Tap | Arrows, then `Space` or `Enter` | booth, then sand, then open |
| Right-click or `Ctrl`+click | Tap and hold | `X` | the other way: straight to sand |
| Click a number | Tap a number | `S`, for the row and column you are on | sweep the rest of a line that has all its booths |
| Undo | Undo | `U` or `Ctrl`+`Z` | take back a move |
| Restart | Restart | `R` | clear the camp, except booths from hints |
| Hint | Hint | `H` | pitch one right booth and say why |
| Menu | Menu | `Esc` or `M` | leave the camp; the journey is kept |
| | | `N` | next camp, once this one is finished |

## Scoring

| | Points |
|---|---|
| Each booth the camp needs | 50 |
| Care, for each booth the camp needs | 50 |
| Each booth pitched over that number | −10, from care only |
| Each hint | −100, but a camp never pays less than 0 |

A booth you take straight back, or brush on to sand, costs nothing. It counts once
you go on to another square. There is no clock and no way to lose. If something on the
board is wrong, a hint takes that away instead.

The journey is saved after every move. **End and keep score** on the menu finishes it
early. Any camp you have reached can be the start of a new journey.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

**Fresh camps** (8×8, 10×10 or 12×12) are new each time. They are not scored or saved,
and the journey waits for you.

## Tests

```powershell
npx playwright test FeastOfBooths/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
