# Nonogram

A picture-logic puzzle. Work out from the numbers which squares are filled, and a
hidden picture from Scripture appears, with its verse.

> "Thy word is a lamp unto my feet, and a light unto my path." Psalm 119:105

Open `index.html` in a browser. Nothing needs to be built or installed.

## How to play

- The numbers beside a row or column are its runs of filled squares, in order. `4 2`
  means four together, then a gap of at least one square, then two together.
- Fill the squares that must be part of the picture. Cross out ✕ the ones that
  cannot be. Crosses are only notes.
- A clue fades once its line has the right runs. When every clue is met, the picture
  is found.
- There are eighteen pictures: three of 5×5, eleven of 10×10 and four of 15×15. Every
  one is open from the start, has exactly one answer, and never needs a guess.

| Mouse | Touch | Key | Action |
|---|---|---|---|
| Click | Tap | Arrows or `WASD`, then `Space`, `Enter` or `F` | fill or empty a square |
| Right-click or `Ctrl`+click | Tap and hold | `X` | cross or uncross a square |
| Drag | Slide, or hold and then slide | | the same for a whole run |
| ✕ | ✕ | | make clicks and taps cross squares out |
| Undo | Undo | `U` or `Ctrl`+`Z` | take back a move |
| Restart | Restart | `R` | empty the board |
| Hint | Hint | `H` | settle one line and say why |
| Menu | Menu | `Esc` or `M` | choose a picture, or end the journey |
| | | `N`, `P` | next or previous picture |

You can leave a picture half done and come back to it.

## Scoring

| | Points |
|---|---|
| Each filled square in the picture | 10 |
| Each square a hint filled for you | 0 |
| Each hint | −10 |
| Each wrong square filled | −10, but never more than half of the picture's points |

Each picture pays once in a journey. There is no clock and no way to lose. If
something on the board is wrong, a hint takes that away instead.

The journey is saved after every move. It ends when all eighteen pictures are found,
or when you choose **End and keep score** on the menu. The best five scores are kept
in the browser with the names you give them. Open them with **High scores**.

## Tests

```powershell
npx playwright test Nonogram/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
