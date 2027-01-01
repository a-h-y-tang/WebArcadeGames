# Creation Window

*"God saw all that he had made, and it was very good."* — Genesis 1:31

A stained glass jigsaw. Five windows tell of the days of creation, and each one
has been taken apart: the empty frame stands in the middle of the workbench and
the glass is spread out on either side of it. Drag the pieces back into the
frame, and when the last one clicks home the window lights up and shows the
verse for that day.

Every window is painted in code — there are no image files anywhere in the
folder — so the glass is cut fresh each time you play.

Open `index.html` in any browser. No build step, no server, no dependencies.

## The five windows

| Window | Verse |
|---|---|
| Let there be light | Genesis 1:3 |
| The waters and the sky | Genesis 1:7-8 |
| Land, seed and fruit | Genesis 1:11 |
| Sun, moon and stars | Genesis 1:16 |
| Fish of the sea, birds of the air | Genesis 1:20 |

## How to play

- **Drag** a piece from the workbench into the frame. Close enough is good
  enough: a piece within a third of its own width of home clicks into place and
  stays there.
- A **faint ghost** of the finished window shows through the empty frame, so
  there is always a clue about where a piece belongs.
- **Hint** sends one more piece home when a piece has you beaten. Hints are
  counted but never run out.
- **Shuffle** tips the loose glass out again; **New Cut** cuts the same window
  into fresh pieces.
- Finish a window to read its verse, then press **Next window** for the next day
  of creation.

## Controls

| Input | Action |
|---|---|
| Mouse drag | pick a piece up, carry it, drop it |
| Finger drag | the same, on a phone or tablet |
| `Space` | choose the next piece that is still loose |
| Arrow keys | carry the chosen piece (hold `Shift` for single-pixel steps) |
| `Enter` | press the chosen piece into the frame |
| `H` | hint | 
| `R` | shuffle the glass |
| `N` | a new cut of the same window |
| `1` `2` `3` | easy (9 pieces), standard (16), hard (25) |

## Development

The code is explained in [DESIGN.md](DESIGN.md).

Tests live in `tests/` and run from the repository root:

```powershell
npx playwright test CreationWindow/tests/
```

`creation-window.spec.js` plays the game with a mouse and keyboard;
`creation-window.touch.spec.js` plays it on an emulated iPhone.
