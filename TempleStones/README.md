# Temple Stones

*"In building the temple, only blocks dressed at the quarry were used, and no
hammer, chisel or any other iron tool was heard at the temple site."* — 1 Kings 6:7

A falling-block puzzle themed on the building of Solomon's temple, built with
plain HTML5 canvas and JavaScript — no build step, no dependencies. The stones
arrive already cut to shape; slide and rotate them so they fit together into
complete courses. Each finished course is set in place, scoring points and
raising the level, while you stay ahead of the rising pile.

![Temple Stones screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser — on a computer, a tablet or a phone.
Press any arrow key or **Space** (or click **Start Game**) to begin.

| Key | Touch | Action |
|---|---|---|
| ← / → | ◀ ▶ or swipe left/right | Move the stone left / right |
| ↑ | ▲ or swipe up | Rotate clockwise |
| ↓ | ▼ or swipe down | Soft drop (fall one row, +1 point) |
| Space | **Drop** | Hard drop (slam to the bottom and lock, +2 per cell) |
| C | **Hold** | Set the stone aside, or swap it back (once per stone) |
| P | **❚❚** | Pause / resume |

- Clear **1 / 2 / 3 / 4** rows at once for **100 / 300 / 500 / 800** points,
  multiplied by your current level.
- Every 10 cleared lines raises the level and speeds up the drop. There are
  **twenty levels**, each a named course of the temple — Foundation Stones,
  Cedar Beams, Bronze Sea, Holy Place, on to Glory Fills the House — and the
  new course is announced across the well as you reach it.
- The **next three stones** are always shown, and they come from a seven-bag
  shuffle: every shape turns up once per bag, so there are no long droughts.
- The **hold box** keeps one stone back for when you need it. One swap per
  stone.
- A translucent **ghost** shows where the current stone will land.
- Your best score is saved in the browser's `localStorage`.

The game ends when a new stone can no longer fit at the top of the well.

## On a phone

The well is sized to whatever room the page has: it keeps its 10 × 20 shape and
fills the screen on a laptop, a narrow window or a phone held upright or
sideways. On a touch screen the shared control bar adds a D-pad, **Drop**,
**Hold** and pause buttons below the well, the side panel moves above the
board, and swiping the well works as well as the buttons. Switching apps pauses
the game rather than ending it. Held sideways a phone has no room for a tall
well once the buttons are on screen, so the game says so and asks for the phone
upright.

## Development

Temple Stones follows the repo-wide test setup. From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test TempleStones/tests/
```

The desktop tests run in `tests/temple-stones.spec.js`; the phone tests (touch
only, emulating an iPhone 13) run in `tests/temple-stones.touch.spec.js`.

See [DESIGN.md](DESIGN.md) for how the code is structured.
